#!/usr/bin/env python3
"""One-purpose PostgreSQL client bootstrap; no global install or DB access."""
import ctypes
import gzip
import hashlib
import io
import os
import pathlib
import posixpath
import re
import subprocess
import tarfile
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[2]
TOOLCHAIN = ROOT / '.toolchain'
TARGET = TOOLCHAIN / 'postgresql-client-17.12-linux-x64'
FINGERPRINT = 'B97B0AFCAA1A47F044F244A07FCC7D46ACCC4CF8'
APT = 'https://apt.postgresql.org/pub/repos/apt/'

def run(args, **kwargs):
    return subprocess.run(args, check=True, timeout=90, **kwargs)

def download(url, path):
    run(['curl', '--fail', '--silent', '--show-error', '--location', '--proto', '=https', '--proto-redir', '=https', '--max-time', '60', url, '-o', str(path)])

def assert_key_fingerprint(colon_output):
    lines = colon_output.splitlines()
    fingerprints = [line.split(':')[9] for line in lines if line.startswith('fpr:')]
    if sum(line.startswith('pub:') for line in lines) != 1 or fingerprints != [FINGERPRINT]:
        raise RuntimeError('Repository key bundle must contain only the pinned signing key')

def assert_signed_by_pin(status_output):
    valid = [line.split()[2] for line in status_output.splitlines() if line.startswith('[GNUPG:] VALIDSIG ') and len(line.split()) > 2]
    if valid != [FINGERPRINT]: raise RuntimeError('Release signature does not match the pinned signer')

def safe_extract(package, destination):
    data = run(['dpkg-deb', '--fsys-tarfile', str(package)], stdout=subprocess.PIPE).stdout
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:') as archive:
        members = archive.getmembers()
        seen, links = set(), set()
        for member in members:
            parts = pathlib.PurePosixPath(member.name).parts
            if member.name.startswith('/') or '..' in parts or not (member.isdir() or member.isfile() or member.issym() or member.islnk()):
                raise ValueError('Unsafe archive member')
            name = posixpath.normpath(member.name)
            if name in seen: raise ValueError('Duplicate archive member')
            seen.add(name)
            if member.issym() or member.islnk():
                if member.linkname.startswith('/'):
                    raise ValueError('Absolute archive link')
                base = posixpath.dirname(name) if member.issym() else ''
                resolved = posixpath.normpath(posixpath.join(base, member.linkname))
                if resolved == '..' or resolved.startswith('../'): raise ValueError('Escaping archive link')
                links.add(name)
        for name in seen:
            if any(str(parent) in links for parent in pathlib.PurePosixPath(name).parents if str(parent) != '.'):
                raise ValueError('Archive member beneath link')
        destination.mkdir()
        archive.extractall(destination, members=members, filter='data')

def main():
    if os.uname().sysname != 'Linux' or os.uname().machine != 'x86_64': raise RuntimeError('Linux x86_64 is required')
    if TOOLCHAIN.is_symlink() or not TOOLCHAIN.is_dir() or TOOLCHAIN.resolve().parent != ROOT: raise RuntimeError('Unsafe or missing workspace toolchain directory')
    if os.path.lexists(TARGET): raise RuntimeError('Existing target preserved; refusing replacement')
    stage = pathlib.Path(tempfile.mkdtemp(prefix='.pg-client-stage-', dir=TOOLCHAIN))
    print(f'Retained staging directory: {stage}', flush=True)
    key, ring, release, index = (stage / name for name in ('key.asc', 'key.gpg', 'InRelease', 'Packages.gz'))
    download('https://www.postgresql.org/media/keys/ACCC4CF8.asc', key)
    out = run(['gpg', '--batch', '--show-keys', '--with-colons', str(key)], stdout=subprocess.PIPE, text=True).stdout
    assert_key_fingerprint(out)
    run(['gpg', '--batch', '--yes', '--dearmor', '--output', str(ring), str(key)])
    download(APT + 'dists/noble-pgdg/InRelease', release)
    status = run(['gpgv', '--status-fd', '1', '--keyring', str(ring), str(release)], stdout=subprocess.PIPE, text=True).stdout
    assert_signed_by_pin(status)
    text = release.read_text()
    section = text.split('SHA256:\n', 1)[1].split('\nSHA512:', 1)[0]
    matches = [line.split() for line in section.splitlines() if len(line.split()) == 3 and line.split()[2] == 'main/binary-amd64/Packages.gz']
    if len(matches) != 1: raise RuntimeError('Missing or ambiguous signed package index hash')
    expected, size, _ = matches[0]
    download(APT + 'dists/noble-pgdg/main/binary-amd64/Packages.gz', index)
    if hashlib.sha256(index.read_bytes()).hexdigest() != expected or index.stat().st_size != int(size): raise RuntimeError('Package index integrity mismatch')
    packages = gzip.decompress(index.read_bytes()).decode().split('\n\n')
    runtime = stage / 'runtime'; runtime.mkdir()
    specs = [('postgresql-client-17', '17.12-1.pgdg24.04+1', 'client'), ('libpq5', '18.7-1.pgdg24.04+2', 'libpq')]
    for name, version, folder in specs:
        records = []
        for block in packages:
            if block.startswith('Package: ' + name + '\n'):
                fields = dict(line.split(': ', 1) for line in block.splitlines() if ': ' in line)
                if fields.get('Version') == version and fields.get('Architecture') == 'amd64': records.append(fields)
        if len(records) != 1: raise RuntimeError(f'Pinned {name} not uniquely present in signed index')
        entry = records[0]; filename = entry['Filename']; checksum = entry['SHA256']
        if not re.fullmatch(r'pool/[A-Za-z0-9._+/-]+\.deb', filename) or '..' in pathlib.PurePosixPath(filename).parts or not re.fullmatch(r'[a-f0-9]{64}', checksum): raise RuntimeError('Unsafe package metadata')
        package = stage / (folder + '.deb'); download(APT + filename, package)
        if hashlib.sha256(package.read_bytes()).hexdigest() != checksum or package.stat().st_size != int(entry['Size']): raise RuntimeError(f'{name} package integrity mismatch')
        safe_extract(package, runtime / folder)
    binary = runtime / 'client/usr/lib/postgresql/17/bin'
    lib = runtime / 'libpq/usr/lib/x86_64-linux-gnu'
    env = {**os.environ, 'LD_LIBRARY_PATH': str(lib)}
    for name in ('pg_dump', 'pg_restore'):
        executable = binary / name
        links = run(['ldd', str(executable)], env=env, stdout=subprocess.PIPE, text=True).stdout
        if 'not found' in links: raise RuntimeError(f'{name} has missing shared libraries')
        if f'libpq.so.5 => {lib}/libpq.so.5' not in links: raise RuntimeError(f'{name} did not resolve workspace-local libpq')
        version = run([str(executable), '--version'], env=env, stdout=subprocess.PIPE, text=True).stdout.strip()
        if not re.match(rf'^{name} \(PostgreSQL\) 17\.12(?:\s|$)', version): raise RuntimeError(f'{name} version mismatch')
        print(version, flush=True)
    # Linux renameat2 NOREPLACE prevents a raced target from being overwritten.
    libc = ctypes.CDLL(None, use_errno=True)
    libc.renameat2.argtypes = [ctypes.c_int, ctypes.c_char_p, ctypes.c_int, ctypes.c_char_p, ctypes.c_uint]
    if libc.renameat2(-100, os.fsencode(runtime), -100, os.fsencode(TARGET), 1) != 0:
        raise OSError(ctypes.get_errno(), 'Atomic no-replace promotion failed')
    print(f'Verified workspace-local PostgreSQL clients: {TARGET}', flush=True)
    print('Run with the local libpq directory on LD_LIBRARY_PATH; no database was contacted.')

if __name__ == '__main__':
    try: main()
    except Exception as error:
        print(f'Bootstrap stopped without replacing existing files: {error}', file=__import__('sys').stderr)
        raise SystemExit(1)

import importlib.util
import io
import pathlib
import tarfile
import tempfile
import types
import unittest
from unittest.mock import patch

path = pathlib.Path(__file__).with_name('bootstrap-pg-client-local.py')
spec = importlib.util.spec_from_file_location('bootstrap_pg_client_local', path)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

def archive(entries):
    out = io.BytesIO()
    with tarfile.open(fileobj=out, mode='w') as tar:
        for name, kind, target in entries:
            item = tarfile.TarInfo(name)
            if kind == 'file':
                data = b'fixture'; item.size = len(data); tar.addfile(item, io.BytesIO(data))
            else:
                item.type = tarfile.SYMTYPE; item.linkname = target; tar.addfile(item)
    return out.getvalue()

class SafetyTests(unittest.TestCase):
    def extract(self, entries):
        root = pathlib.Path(tempfile.mkdtemp(prefix='b5-pg-extract-test-'))
        with patch.object(module, 'run', return_value=types.SimpleNamespace(stdout=archive(entries))):
            module.safe_extract(root / 'fake.deb', root / 'out')
        return root

    def test_relative_link_inside_tree_is_allowed(self):
        root = self.extract([('lib/libpq.so.5.18', 'file', ''), ('lib/libpq.so.5', 'link', 'libpq.so.5.18')])
        self.assertEqual((root / 'out/lib/libpq.so.5').read_bytes(), b'fixture')

    def test_traversal_and_absolute_and_link_ancestor_are_rejected(self):
        for entries in [
            [('../escape', 'file', '')],
            [('/absolute', 'file', '')],
            [('lib/bad', 'link', '../../outside')],
            [('lib/link', 'link', 'inside'), ('lib/link/child', 'file', '')],
            [('lib/file', 'file', ''), ('lib/file', 'file', '')],
        ]:
            with self.subTest(entries=entries), self.assertRaises(ValueError): self.extract(entries)

    def test_key_bundle_and_valid_signature_must_contain_only_pinned_identity(self):
        key = 'pub:::::::::\nfpr:::::::::' + module.FINGERPRINT + ':\n'
        module.assert_key_fingerprint(key)
        module.assert_signed_by_pin('[GNUPG:] VALIDSIG ' + module.FINGERPRINT + ' 2026-01-01\n')
        for extra in ['pub:::::::::\nfpr:::::::::' + 'A' * 40 + ':\n', 'sub:::::::::\nfpr:::::::::' + 'A' * 40 + ':\n']:
            with self.subTest(extra=extra), self.assertRaises(RuntimeError): module.assert_key_fingerprint(key + extra)
        for status in ['', '[GNUPG:] VALIDSIG ' + 'A' * 40 + ' 2026-01-01\n', '[GNUPG:] VALIDSIG ' + module.FINGERPRINT + ' 2026-01-01\n[GNUPG:] VALIDSIG ' + 'A' * 40 + ' 2026-01-01\n']:
            with self.subTest(status=status), self.assertRaises(RuntimeError): module.assert_signed_by_pin(status)

if __name__ == '__main__': unittest.main()

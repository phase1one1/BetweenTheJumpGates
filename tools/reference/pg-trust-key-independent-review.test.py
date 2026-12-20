"""Offline review of trust helper assumptions; never downloads or installs."""
import importlib.util
from pathlib import Path
import unittest

path = Path(__file__).resolve().parents[2] / 'scripts/db/bootstrap-pg-client-local.py'
spec = importlib.util.spec_from_file_location('pg_bootstrap_review', path)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

class TrustHelperReview(unittest.TestCase):
    def test_subkey_and_multiple_valid_signatures_fail_closed(self):
        primary = 'pub:::::::::\nfpr:::::::::' + module.FINGERPRINT + ':\n'
        subkey = 'sub:::::::::\nfpr:::::::::' + 'A'*40 + ':\n'
        with self.assertRaises(RuntimeError): module.assert_key_fingerprint(primary + subkey)
        status = '[GNUPG:] VALIDSIG ' + module.FINGERPRINT + ' 2026-01-01\n'
        with self.assertRaises(RuntimeError): module.assert_signed_by_pin(status + status)

    def test_incomplete_validsig_text_is_accepted_by_helper_in_isolation(self):
        # The actual caller relies on successful genuine gpgv output; this
        # function alone does not parse or authenticate a complete status line.
        module.assert_signed_by_pin('[GNUPG:] VALIDSIG ' + module.FINGERPRINT)

    def test_unknown_and_wrong_signer_are_rejected(self):
        with self.assertRaises(RuntimeError): module.assert_signed_by_pin('')
        with self.assertRaises(RuntimeError): module.assert_signed_by_pin('[GNUPG:] VALIDSIG ' + 'A'*40)

if __name__ == '__main__': unittest.main()

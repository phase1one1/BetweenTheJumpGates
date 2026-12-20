"""Draft schema checks using independently installed jsonschema, not game tests."""
from copy import deepcopy
from hashlib import sha256
from pathlib import Path
import json
import unittest
from jsonschema import Draft202012Validator, RefResolver

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
ID_SCHEMA = json.loads((HERE / 'content-id.v1.schema.json').read_text(encoding='utf8'))
MANIFEST_SCHEMA = json.loads((HERE / 'orientation-fixture-manifest.v1.schema.json').read_text(encoding='utf8'))
EXAMPLE = json.loads((HERE / 'orientation-fixture-manifest.example.json').read_text(encoding='utf8'))
Draft202012Validator.check_schema(ID_SCHEMA)
Draft202012Validator.check_schema(MANIFEST_SCHEMA)
RESOLVER = RefResolver.from_schema(MANIFEST_SCHEMA, store={ID_SCHEMA['$id']: ID_SCHEMA})
VALIDATOR = Draft202012Validator(MANIFEST_SCHEMA, resolver=RESOLVER)

class SchemaTests(unittest.TestCase):
    def test_example_and_file_hash(self):
        self.assertEqual(list(VALIDATOR.iter_errors(EXAMPLE)), [])
        self.assertEqual(sha256((ROOT / EXAMPLE['runtimePath']).read_bytes()).hexdigest(), EXAMPLE['sha256'])

    def test_content_id_syntax(self):
        validator = Draft202012Validator(ID_SCHEMA)
        for value in ('asset.fixture.orientation', 'system.sigma_957'):
            self.assertTrue(validator.is_valid(value), value)
        for value in ('asset', 'asset..fixture', 'Asset.fixture', 'asset.2fixture', 'asset.fixture\n', 'asset.é', 1, 'x.' + 'a' * 127):
            self.assertFalse(validator.is_valid(value), repr(value))

    def test_rejects_wrong_axes_transforms_and_unknown_fields(self):
        for change in (
            lambda d: d.update(forward='+Z'),
            lambda d: d['root'].update(scale=[1, 1, -1]),
            lambda d: d['sockets']['engine_01'].update(translation=[0, 0, -0.35]),
            lambda d: d['sockets']['cockpit_view'].update(extra=True),
            lambda d: d['sockets'].pop('mount_weapon_01'),
            lambda d: d.update(unexpected=True),
            lambda d: d.update(id='asset.INVALID'),
        ):
            candidate = deepcopy(EXAMPLE)
            change(candidate)
            self.assertFalse(VALIDATOR.is_valid(candidate), candidate)

if __name__ == '__main__':
    unittest.main()

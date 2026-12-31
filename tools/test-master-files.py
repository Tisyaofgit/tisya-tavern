"""Exercise the independent L14 checkout, round trip and failure boundaries."""
import importlib.util
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

spec = importlib.util.spec_from_file_location('master_files', Path(__file__).with_name('master-files.py'))
master = importlib.util.module_from_spec(spec)
spec.loader.exec_module(master)


class MasterFilesTest(unittest.TestCase):
    def test_round_trip(self):
        with TemporaryDirectory() as tmp:
            target = Path(tmp) / 'export'
            files = master.assemble(master.ROOT)
            master.save_new(target, files)
            with self.assertRaises(FileExistsError):
                master.save_new(target, files)
            sources = master.split(target, master.parse(master.read(master.ROOT / 'index.json')))
            for name, text in sources.items():
                self.assertEqual(text, master.read(master.ROOT / name), name)
            self.assertNotIn('runtime-supplement.json', sources)
            (target / master.FORM).write_text('untrusted', encoding='utf-8')
            with self.assertRaisesRegex(ValueError, 'L14 mismatch'):
                master.split(target, {})

    def test_corruption_and_session_guards(self):
        with TemporaryDirectory() as tmp:
            directory = Path(tmp) / 'isolated'
            # Only public source definitions, no checkout or historical Git objects.
            paths = [p for p in master.ROOT.rglob('*') if p.is_file()]
            master.save_new(directory, {p.relative_to(master.ROOT).as_posix(): master.read(p) for p in paths})
            for name, before, after, failure in [
                ('empty-session.json', '"history": []', '"history": [1]', 'bound session'),
                ('index.json', 'jobs.json', '../jobs.json', 'invalid master file'),
                ('reference/forms-view.txt', '{{L14:字段注册}}', '', 'invalid layout slots'),
                ('reference/compiler.txt', 'Python', 'Changed', 'L14 mismatch'),
                ('SHA256SUMS', '563de28f', '00000000', 'manifest changed'),
            ]:
                with self.subTest(name=name):
                    path = directory / name
                    original = master.read(path)
                    self.assertIn(before, original)
                    path.write_bytes(original.replace(before, after, 1).encode())
                    with self.assertRaisesRegex(ValueError, failure):
                        master.assemble(directory)
                    path.write_bytes(original.encode())


if __name__ == '__main__':
    unittest.main()

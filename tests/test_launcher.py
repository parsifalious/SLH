"""Platform-specific environment paths and mode isolation without installing packages."""
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch, Mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import launch

class PortableLauncher(unittest.TestCase):
    def test_platform_envs(self):
        self.assertEqual(launch.environment_name("Darwin","arm64",(3,12)), ".venv-darwin-arm64-py312")
        self.assertEqual(launch.environment_name("Windows","AMD64",(3,12)), ".venv-windows-amd64-py312")
        self.assertEqual(launch.environment_name("Linux","x86_64",(3,12)), ".venv-linux-x86_64-py312")
        root=Path("project with spaces")
        self.assertEqual(launch.environment_python(root,"Windows"),root/"Scripts/python.exe")
        self.assertEqual(launch.environment_python(root,"Darwin"),root/"bin/python")
    def test_demo_does_not_touch_live_database(self):
        base={"DATABASE_URL":"postgresql://example","SLH_DB":"student-teams.db","SLH_HOST":"0.0.0.0","SLH_LEGACY_LOGIN":"1","SLH_DEMO_MODE":"1","MS_CLIENT_ID":"example"}
        demo=launch.build_env(True,base)
        self.assertNotIn("DATABASE_URL",demo)
        self.assertEqual(Path(demo["SLH_DB"]).name,"student-demo.db")
        self.assertEqual(demo["SLH_HOST"],"127.0.0.1")
        normal=launch.build_env(False,base)
        self.assertNotIn("SLH_DEMO_MODE",normal)
        self.assertNotIn("SLH_LEGACY_LOGIN",normal)
        self.assertEqual(normal["SLH_DB"],"student-teams.db")
        self.assertEqual(normal["MS_CLIENT_ID"],"example")
        self.assertEqual(base["SLH_HOST"],"0.0.0.0")
    def test_requirements_cache(self):
        with tempfile.TemporaryDirectory(prefix="SLH launcher test ") as tmp:
            directory=Path(tmp)/launch.environment_name()
            python=launch.environment_python(directory)
            python.parent.mkdir(parents=True)
            python.touch()
            ok=Mock(returncode=0)
            with patch.object(launch,"run",return_value=ok) as run:
                self.assertEqual(launch.prepare_environment(directory),python)
                self.assertTrue(any("pip" in c.args for c in run.call_args_list))
                self.assertEqual((directory/".slh-requirements").read_text().strip(),launch.dependency_stamp())
            with patch.object(launch,"run",return_value=ok) as run:
                launch.prepare_environment(directory)
                self.assertFalse(any("pip" in c.args for c in run.call_args_list))
    def test_check_only(self):
        with patch.object(launch,"prepare_environment") as create:
            self.assertEqual(launch.main(["--check"]),0)
            create.assert_not_called()

if __name__=="__main__":unittest.main()

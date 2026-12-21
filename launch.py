"""Portable local launcher for Windows, macOS and Linux (Python 3.12)."""
from __future__ import annotations

import argparse
import hashlib
import os
from pathlib import Path
import platform
import re
import socket
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
REQUIREMENTS = ROOT / "requirements.txt"

def environment_name(system=None, machine=None, version=None):
    system = system or platform.system()
    machine = machine or platform.machine()
    version = version or sys.version_info[:2]
    safe = lambda value: re.sub(r"[^a-z0-9_-]", "-", value.lower())
    return f".venv-{safe(system)}-{safe(machine)}-py{version[0]}{version[1]}"

def environment_python(directory, system=None):
    return directory / ("Scripts/python.exe" if (system or platform.system()) == "Windows" else "bin/python")

def build_env(demo, base=None):
    env = dict(os.environ if base is None else base)
    # The ordinary launcher is always local and never enables public demo logins.
    env["SLH_HOST"] = "127.0.0.1"
    if demo:
        env.pop("DATABASE_URL", None)
        env.update(SLH_DB=str(ROOT / "student-demo.db"), SLH_DEMO_MODE="1", SLH_LEGACY_LOGIN="1")
    else:
        env.pop("SLH_DEMO_MODE", None)
        env.pop("SLH_LEGACY_LOGIN", None)
    return env

def run(*args, **kwargs):
    return subprocess.run([str(arg) for arg in args], cwd=ROOT, **kwargs)

def dependency_stamp():
    return hashlib.sha256(REQUIREMENTS.read_bytes()).hexdigest()

def prepare_environment(directory):
    python = environment_python(directory)
    if not python.is_file():
        if directory.exists():
            raise RuntimeError(f"Incomplete local environment: {directory.name}. Rename that folder and try again.")
        print("Creating local Python environment...", flush=True)
        run(sys.executable, "-m", "venv", directory, check=True)
    probe = run(python, "-c", "import sys, sqlite3; assert sys.version_info[:2]==(3,12); assert sqlite3.sqlite_version_info >= (3,35,0)", capture_output=True)
    if probe.returncode:
        raise RuntimeError(f"Invalid local environment: {directory.name}. Rename it and try again.")
    marker = directory / ".slh-requirements"
    desired = dependency_stamp()
    imports = run(python, "-c", "import fastapi,uvicorn,msal,pypdf,requests", capture_output=True)
    if imports.returncode or not marker.is_file() or marker.read_text().strip() != desired:
        print("Installing dependencies (internet required on first launch or after dependency changes)...", flush=True)
        run(python, "-m", "pip", "install", "-r", REQUIREMENTS, check=True)
        run(python, "-c", "import fastapi,uvicorn,msal,pypdf,requests", check=True)
        marker.write_text(desired+"\n")
    else:
        print("Dependencies ready; no internet needed to start the local server.", flush=True)
    return python

def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--demo", action="store_true", help="Use a separate offline sample database")
    parser.add_argument("--check", action="store_true", help="Show local platform/settings without creating files or installing packages")
    parser.add_argument("--no-browser", action="store_true", help="Only start server; open Chrome manually")
    args=parser.parse_args(argv)
    if sys.version_info[:2] != (3,12):
        print(f"Python 3.12 is required. Detected {platform.python_version()}. Install Python 3.12 for your OS and CPU architecture.",file=sys.stderr)
        return 1
    directory=ROOT/environment_name()
    print(f"Student Life Helper | {platform.system()} {platform.machine()} | Python {platform.python_version()}",flush=True)
    print(f"Mode: {'offline sample' if args.demo else 'normal'} | Environment: {directory.name}",flush=True)
    if args.check:
        return 0
    try:
        # OAuth and the extension use the fixed localhost:8000 origin.
        with socket.socket(socket.AF_INET,socket.SOCK_STREAM) as sock:
            sock.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1)
            sock.bind(("127.0.0.1",8000))
    except OSError:
        print("Port 8000 is already in use. Stop the previous SLH server and try again.",file=sys.stderr)
        return 1
    try:
        python=prepare_environment(directory)
        env=build_env(args.demo)
        if args.no_browser:
            env["NO_BROWSER"]="1"
        print("Open http://localhost:8000 in Chrome or Edge. Press Ctrl+C to stop.",flush=True)
        # Absolute paths and an explicit working directory support paths containing spaces.
        os.chdir(ROOT)
        if platform.system()!="Windows":
            os.execve(str(python),[str(python),str(ROOT/"server.py")],env)
        return run(python,ROOT/"server.py",env=env).returncode
    except KeyboardInterrupt:
        return 130
    except (OSError, RuntimeError, subprocess.CalledProcessError) as exc:
        print(f"Startup failed: {exc}. Check Python 3.12, disk space and first-install internet access.",file=sys.stderr)
        return 1

if __name__=="__main__":
    raise SystemExit(main())

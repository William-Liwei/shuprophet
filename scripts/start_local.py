"""One command local Studio setup/start."""

import argparse
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]


def frontend_build():
    for candidate in (ROOT / "frontend/dist", ROOT / "dist"):
        if (candidate / "index.html").is_file():
            return candidate
    return None


def check_setup(port, private, skip_setup):
    """Inspect startup prerequisites without installing or starting anything."""
    build = frontend_build()
    npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")
    print("引擎：" + ("鼠先知引擎-私有版" if private else "鼠先知引擎-基础版"))
    print("前端：" + (str(build.relative_to(ROOT)) if build else "未构建"))
    if not skip_setup:
        print("npm：" + ("可用" if npm else "未找到（首次构建需要 Node.js 和 npm）"))
    if port == 0:
        print("端口：启动后自动选择本机端口，不占用预设端口。")
        available = True
    else:
        with socket.socket(socket.AF_INET,socket.SOCK_STREAM) as listener:
            try:
                if os.name != "nt":
                    listener.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1)
                listener.bind(("127.0.0.1",port))
                listener.listen(1)
                available = True
            except OSError:
                available = False
        print("端口：" + (f"{port} 检查时可用。" if available else f"{port} 不可用。请选择其他端口，基础版也可以使用 --port 0。"))
    if skip_setup and not build:
        print("缺少前端构建。去掉 --skip-setup 后重新构建。")
    return 0 if available and (bool(build) if skip_setup else bool(npm)) else 1


def main():
    parser = argparse.ArgumentParser(description="Start ShuProphet Data Studio locally")
    parser.add_argument("--skip-setup", action="store_true", help="Use the current Python environment and existing frontend build")
    parser.add_argument("--port", type=int, default=8080, help="Local port; 0 selects a free port in Basic mode")
    parser.add_argument("--basic", action="store_true", help="Use the included Basic engine even if a private backend is present")
    parser.add_argument("--check", action="store_true", help="Check local prerequisites without installing packages or starting the server")
    args = parser.parse_args()
    requirements = ROOT / "backend" / "requirements-studio.txt"
    private = not args.basic and requirements.is_file() and (ROOT / "backend" / "studio_app.py").is_file()
    if not 0 <= args.port <= 65535:
        parser.error("Port must be between 0 and 65535")
    if private and args.port == 0:
        parser.error("Automatic port selection is Basic-only. Choose a fixed port or use --basic.")
    if args.check:
        return check_setup(args.port, private, args.skip_setup)
    python = sys.executable
    if not args.skip_setup:
        if private:
            venv = ROOT / ".venv-studio"
            interpreter = venv / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
            if not interpreter.exists():
                subprocess.run([sys.executable, "-m", "venv", str(venv)], check=True)
            python = str(interpreter)
            subprocess.run([python, "-m", "pip", "install", "-r", str(requirements)], check=True)
        npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")
        if not npm:
            parser.error("Node.js 22+ and npm are required")
        subprocess.run([npm, "ci"], cwd=ROOT / "frontend", check=True)
        subprocess.run([npm, "run", "build"], cwd=ROOT / "frontend", check=True)
    build = frontend_build()
    if not build:
        parser.error("Frontend build missing. Run without --skip-setup.")
    environment = {**os.environ, "PORT": str(args.port)}
    try:
        if private:
            print(f"ShuProphet Data Studio: http://127.0.0.1:{args.port}", flush=True)
            subprocess.run([python, "studio_app.py"], cwd=ROOT / "backend", env=environment, check=True)
        else:
            command = [python, str(ROOT / "scripts/basic_engine.py"), "--port", str(args.port), "--dist", str(build)]
            if os.name != "nt":
                os.execv(python, command)
            return subprocess.run(command,cwd=ROOT).returncode
    except KeyboardInterrupt:
        return 0


if __name__ == "__main__":
    raise SystemExit(main())

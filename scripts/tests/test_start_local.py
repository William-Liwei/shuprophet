import contextlib
import io
import json
import os
from pathlib import Path
import queue
import re
import socket
import subprocess
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch
from urllib.request import urlopen

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import start_local


class StartupTests(unittest.TestCase):
    def invoke_check(self, root, *args):
        buf=io.StringIO()
        with patch.object(start_local,'ROOT',root),patch.object(sys,'argv',['start_local',*args]),patch.object(start_local.subprocess,'run') as run,contextlib.redirect_stdout(buf):
            status=start_local.main()
            run.assert_not_called()
        return status,buf.getvalue()

    def test_offline_check_is_read_only_and_explicitly_selects_basic(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            backend=root/'backend';backend.mkdir()
            (backend/'studio_app.py').touch()
            (backend/'requirements-studio.txt').touch()
            dist=root/'dist';dist.mkdir()
            (dist/'index.html').write_text('fixture')
            self.assertIn('私有版',self.invoke_check(root,'--check','--skip-setup')[1])
            status,log=self.invoke_check(root,'--check','--skip-setup','--basic','--port','0')
            self.assertEqual(status,0)
            self.assertIn('基础版',log)
            self.assertIn('前端：dist',log)
            self.assertIn('自动选择',log)
            self.assertEqual(set(p.name for p in root.iterdir()),{'backend','dist'})
            (dist/'index.html').unlink()
            status,log=self.invoke_check(root,'--check','--skip-setup','--basic','--port','0')
            self.assertEqual(status,1)
            self.assertIn('缺少前端构建',log)

    def test_occupied_socket_is_detected_without_printing_a_fake_url(self):
        with tempfile.TemporaryDirectory() as tmp, socket.socket() as held:
            root=Path(tmp); (root/'index.html').write_text('test')
            held.bind(('127.0.0.1',0));held.listen(1)
            port=held.getsockname()[1]
            status,log=self.invoke_check(root,'--check','--skip-setup','--basic','--port',str(port))
            self.assertEqual(status,1);self.assertIn(f'{port} 不可用',log)
            engine=Path(start_local.__file__).with_name('basic_engine.py')
            process=subprocess.run([sys.executable,str(engine),'--dist',tmp,'--port',str(port)],capture_output=True,text=True,timeout=10)
            self.assertNotEqual(process.returncode,0)
            self.assertNotIn('http://',process.stdout)
            self.assertIn('--port 0',process.stderr)

    def test_real_basic_process_prints_only_the_bound_loopback_url(self):
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp)/'index.html').write_text('<html>Workbench fixture</html>')
            engine=Path(start_local.__file__).with_name('basic_engine.py')
            with subprocess.Popen([sys.executable,str(engine),'--dist',tmp,'--port','0'],stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True) as process:
                try:
                    lines=queue.Queue()
                    threading.Thread(target=lambda: lines.put(process.stdout.readline()),daemon=True).start()
                    url=re.search(r'http://127\.0\.0\.1:[1-9][0-9]*',lines.get(timeout=8))[0]
                    with urlopen(url+'/api/studio/capabilities',timeout=5) as resp:
                        feature=json.load(resp)
                    self.assertEqual(feature['engine'],'basic')
                    self.assertTrue(feature['dataset_upload']['available'])
                    with urlopen(url,timeout=5) as page:
                        self.assertIn(b'Workbench fixture',page.read())
                finally:
                    process.terminate()
                    process.wait(timeout=5)

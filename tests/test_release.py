"""Exercise version and publication logic with local Git and a simulated GitHub API."""
from pathlib import Path
import sys, os, subprocess, tempfile, unittest, json
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'scripts'))
import release, version


class Versions(unittest.TestCase):
    def test_increment(self):
        self.assertEqual(version.next_patch(['v1.0']), ('1.0.1','v1.0'))
        self.assertEqual(version.next_patch(['v1.0.9','v1.0.10','v2.0.0-rc.1','unrelated']), ('1.0.11','v1.0.10'))

    def test_plan(self):
        with tempfile.TemporaryDirectory() as folder, patch.dict(os.environ, GITHUB_EVENT_NAME='push', GITHUB_REF='refs/heads/main', GITHUB_RUN_NUMBER='33'):
            def git(*args):
                return subprocess.check_output(['git','-C',folder,*args],text=True).strip()
            git('init','-q','-b','main')
            for i in range(2):
                git('-c','user.name=CI','-c','user.email=test@example.org','commit','-qm','test','--allow-empty')
                if not i:
                    git('tag','v1.0')
            with patch.dict(os.environ,GIT_DIR=folder+'/.git',GITHUB_SHA=git('rev-parse','HEAD')):
                self.assertEqual(version.plan()['version'],'1.0.1')
                self.assertEqual(version.plan()['publish'],'true')
                with patch.dict(os.environ,GITHUB_EVENT_NAME='pull_request'):
                    self.assertEqual(version.plan()['version'],'1.0.1-preview.33')
                    self.assertEqual(version.plan()['publish'],'false')
                with patch.dict(os.environ,GITHUB_REF='refs/heads/feature/test',GITHUB_EVENT_NAME='workflow_dispatch'):
                    self.assertEqual(version.plan()['publish'],'false')
                git('tag','v1.0.1')
                self.assertEqual(version.plan()['publish'],'false')


class Publication(unittest.TestCase):
    def setUp(self):
        env=patch.dict(os.environ,GITHUB_SHA='a'*40,GITHUB_REPOSITORY='example/studio')
        env.start()
        self.addCleanup(env.stop)
        self.values=dict(version='1.0.1',previous='v1.0',publish='true')
        self.draft=dict(tag_name='v1.0.1',draft=True,target_commitish='a'*40,id=15)
        self.assets=[dict(name='file',digest='sha256:abc',state='uploaded')]
        self.published=dict(self.draft,draft=False,html_url='simulated release')

    def stage(self, responses):
        with patch.object(release,'gh',side_effect=[json.dumps(v) for v in responses]) as mock:
            self.calls=mock
            release.publish(Path('packages'),{'file':'abc'},self.values)

    def test_draft_then_publish(self):
        self.stage([[[]],None,[[self.draft]],None,dict(self.draft,assets=self.assets),self.published])
        self.assertIn('--generate-notes',self.calls.call_args_list[1].args)
        self.assertIn('make_latest=true',self.calls.call_args.args)

    def test_resume(self):
        self.stage([[[self.draft]],None,dict(self.draft,assets=self.assets),self.published])
        self.assertEqual(self.calls.call_args_list[1].args[:2], ('release','upload'))

    def test_stop_before_publish(self):
        for bad in ([],[dict(self.assets[0],digest='sha256:wrong')]):
            with self.assertRaisesRegex(RuntimeError,'checksums'):
                self.stage([[[self.draft]],None,dict(self.draft,assets=bad)])
            self.assertEqual(self.calls.call_count,3)

    def test_do_not_overwrite(self):
        for existing in (self.published,dict(self.draft,target_commitish='b'*40)):
            with self.assertRaisesRegex(RuntimeError,'overwrite'):
                self.stage([[[existing]]])
            self.assertEqual(self.calls.call_count,1)

    def test_preview_cannot_publish(self):
        self.values['publish']='false'
        with self.assertRaisesRegex(RuntimeError,'main commit'):
            self.stage([])

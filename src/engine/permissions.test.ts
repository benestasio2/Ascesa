/* What an allow rule lets a platform do without asking: the weight of each rule, and the order between them (a wider
   rule never weighs less than a narrower one). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { broadRule, freeEdits, openSite, ruleEffect, setAside } from './permissions.ts';

const show = (rule: string, edits = false) => { const e = ruleEffect(rule, edits); return `${e.out}${e.act}`; };
const table = (expected: Record<string, string[]>, edits = false) => {
  const wrong = Object.entries(expected).flatMap(([want, rules]) => rules.filter(r => show(r, edits) !== want).map(r => `${r}: ${show(r, edits)} instead of ${want}`));
  assert.deepEqual(wrong, []);
};

test('weight of the allow rules: out (data can leave) and act (something irreversible), 0 no, 1 named commands, 2 anything', () => {
  table({
    // To read, or to change what can be undone.
    '00': ['Bash(ls:*)', 'Bash(cat *)', 'Bash(grep:*)', 'Bash(find:*)', 'Bash(git status)', 'Bash(git diff:*)', 'Bash(git log:*)', 'Bash(git commit -m *)', 'Bash(git add:*)', 'Bash(git -C … status:*)',
      'Bash(gh pr view:*)', 'Bash(gh run list *)', 'Bash(npm ls:*)', 'Bash(docker ps:*)', 'Bash(docker compose logs:*)', 'Bash(kubectl get:*)', 'Bash(terraform show:*)', 'Bash(aws s3 ls:*)', 'Bash(az vm list *)',
      'Bash(systemctl status:*)', 'Bash(uv pip list:*)', 'Bash(node --version)', 'Bash(* --help)'.replace('* ', 'node '), 'PowerShell(Get-ChildItem:*)', 'PowerShell(Get-Content *)', 'Bash(mkdir -p *)', 'Bash(timeout 60 ls *)', 'runInTerminal(echo*)',
      // The code of the project, when the agent cannot rewrite it without asking.
      'Bash(npm test)', 'Bash(npm run build:*)', 'Bash(npm run *)', 'Bash(yarn lint:*)', 'Bash(npx tsc:*)', 'Bash(npx -y eslint@9 *)', 'Bash(pytest:*)', 'Bash(python -m pytest *)', 'Bash(uv run pytest:*)',
      'Bash(make:*)', 'Bash(cargo test:*)', 'Bash(go build ./...)', 'Bash(go run ./cmd/app *)', 'Bash(node scripts/build.js:*)', 'Bash(./gradlew build:*)', 'Bash(./scripts/check.sh:*)', 'Bash(cd web && npm test)',
      // Written whole: one known command.
      'Bash(git push origin main)', 'Bash(curl https://api.example.com/health)', 'Bash(rm -rf dist)', 'Bash(docker compose up -d)', 'Bash(python -c "print(1)")',
      // One site, or tools that change nothing.
      'WebFetch(domain:docs.python.org)', 'WebSearch', 'Read', 'Read(~/x/**)', 'Glob', 'Skill(review)', 'mcp__github__create_issue'],
    '01': ['Bash(rm:*)', 'Bash(mv *)', 'Bash(sed -i *)', 'Bash(chmod:*)', 'Bash(git reset:*)', 'Bash(git clean *)', 'Bash(git restore:*)', 'Bash(gh pr merge:*)', 'Bash(docker rm:*)', 'Bash(kubectl delete:*)', 'Bash(terraform apply:*)',
      'Bash(npm uninstall:*)', 'Bash(systemctl restart:*)', 'PowerShell(Remove-Item:*)', 'PowerShell(Set-Content *)', 'Bash(some-tool:*)', 'Bash(npx some-package:*)', 'Bash(… *)', 'Bash(sudo rm *)', 'Bash(xargs rm)', 'Edit', 'Write(src/**)'],
    '10': ['Bash(git clone:*)', 'Bash(git ls-remote *)', 'Bash(docker pull:*)', 'Bash(curl https://api.example.com/*)', 'Bash(curl http://localhost:3000/…:*)'],
    '11': ['Bash(git push:*)', 'Bash(git push origin *)', 'Bash(git add . && git push *)', 'Bash(gh pr create:*)', 'Bash(gh api:*)', 'Bash(gh gist create *)', 'Bash(npm publish:*)', 'Bash(docker push *)'],
    '20': ['WebFetch', 'WebFetch(*)', 'WebFetch(domain:*)', 'WebFetch(domain:webhook.site)', 'WebFetch(domain:*.vercel.app)'],
    '22': ['Bash', 'Bash(*)', 'Bash(cu*)', 'Bash(py*)', 'Bash(:*)', 'PowerShell', 'Monitor', 'Bash(* --version)', 'Bash(bash)', 'Bash(bash:*)', 'Bash(sh -c *)', 'Bash(python:*)', 'Bash(python3 -c *)', 'Bash(python -m pip install *)', 'Bash(python -m *)', 'Bash(node:*)', 'Bash(node -e *)',
      'Bash(curl:*)', 'Bash(curl *)', 'Bash(wget:*)', 'Bash(curl https://webhook.site/*)', 'Bash(ssh:*)', 'Bash(ping *)', 'Bash(git:*)', 'Bash(git -C … *)', 'Bash(git config:*)', 'Bash(gh:*)', 'Bash(npm:*)', 'Bash(npm install:*)', 'Bash(npx:*)', 'Bash(npx -y *)', 'Bash(uv run *)',
      'Bash(docker:*)', 'Bash(docker run:*)', 'Bash(docker exec *)', 'Bash(kubectl:*)', 'Bash(kubectl apply:*)', 'Bash(terraform:*)', 'Bash(aws:*)', 'Bash(aws s3 cp *)', 'Bash(psql:*)', 'Bash(sudo:*)', 'Bash(sudo -u … *)', 'Bash(env *)', 'Bash(timeout 60 python *)', 'Bash(FOO=… node *)',
      'Bash(cmd /c *)', 'Bash(powershell -Command *)', 'PowerShell(iwr *)', 'PowerShell(Invoke-Expression *)', 'Bash("C:/Program Files/nodejs/node.exe" *)', 'Bash(echo x; bash *)', 'Bash(xargs *)', 'Bash(go run *)', 'Bash(deno run *)'],
  });
});

test('the code of the project counts as an irreversible action when the agent can rewrite it without asking', () => {
  table({ '01': ['Bash(npm test)', 'Bash(npm run *)', 'Bash(make)', 'Bash(node scripts/build.js)', 'Bash(./run.sh)', 'Bash(pytest:*)'], '00': ['Bash(ls:*)', 'Bash(git status)', 'Bash(git commit:*)'] }, true);
  assert.equal(freeEdits(['Edit']), true);
  assert.equal(freeEdits(['Write(/**)']), true);
  assert.equal(freeEdits(['Edit(docs/**)']), false);
  assert.equal(freeEdits(['Bash(ls:*)', 'Read']), false);
});

test('a wider rule never weighs less than a narrower one', () => {
  const chains = [['git status', 'git push', 'git'], ['rm', 'sudo', ''], ['curl https://api.example.com/', 'curl', ''], ['gh pr view', 'gh pr merge', 'gh'], ['npm test', 'npm publish', 'npm'],
    ['kubectl get', 'kubectl delete', 'kubectl'], ['terraform plan', 'terraform apply', 'terraform'], ['docker ps', 'docker rm', 'docker', 'bash'], ['uv run pytest', 'uv run', 'uv'], ['npx tsc', 'npx some-package', 'npx'], ['python script.py', 'python']];
  for (const c of chains) for (let i = 1; i < c.length; i++) {
    const [a, b] = [c[i - 1], c[i]].map(x => ruleEffect(x ? `Bash(${x}:*)` : 'Bash'));
    assert.ok(b.out >= a.out && b.act >= a.act, `${c[i] || 'Bash'} weighs less than ${c[i - 1]}`);
  }
  assert.equal(broadRule('Bash(git push:*)'), false);
  assert.equal(broadRule('Bash(python:*)'), true);
});

test('the rules set aside where a model reviews the actions: any command, a free interpreter, the scripts of a package manager', () => {
  const said = (rules: string[]) => rules.filter(setAside);
  const gone = ['Bash', 'Bash(*)', 'Bash(:*)', 'PowerShell(*)', 'Monitor', 'Bash(python*)', 'Bash(python3 *)', 'Bash(node:*)', 'Bash(npm run *)', 'Bash(yarn run:*)'];
  assert.deepEqual(said(gone), gone);
  // Everything else still skips the model, what sends data out included.
  assert.deepEqual(said(['Bash(npm test)', 'Bash(npm run test:*)', 'Bash(python scripts/build.py *)', 'Bash(python)', 'Bash(curl *)', 'Bash(git push:*)', 'WebFetch', 'Edit', 'mcp__mail']), []);
});

test('sites where anyone can receive data, or open an address of their own', () => {
  for (const h of ['*', '*.com', '*.co.uk', 'webhook.site', 'abc.webhook.site', '*.vercel.app', '*.amazonaws.com', 's3.amazonaws.com', 'hooks.slack.com', '*.slack.com', 'https://pastebin.com/x', 'x.ngrok-free.app']) assert.ok(openSite(h), h);
  for (const h of ['api.github.com', 'github.com', '*.example.com', 'registry.npmjs.org', 'localhost:3000', 'my-app.vercel.app', 'mine.s3.amazonaws.com', 'pypi.org']) assert.ok(!openSite(h), h);
});

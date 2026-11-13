#!/usr/bin/env node
// Entry point of the ascesa command: checks the Node version, then runs the compiled CLI.
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 18)) {
  console.error(`ASCESA needs Node.js 22.18 or newer (this is ${process.versions.node}). Download it from https://nodejs.org`);
  process.exit(1);
}
await import('../dist/cli/main.js');

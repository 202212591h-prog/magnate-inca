// Compila y arranca el servidor en Rust. Uso: node iniciar.mjs [--cable] [test] [simular N]
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const backend = path.join(path.dirname(fileURLToPath(import.meta.url)), 'backend');
const env = { ...process.env };
const cargo = [];
// En Windows sin las herramientas C++ de Visual Studio se usa el compilador de MSYS2.
const msys = 'C:\\msys64\\ucrt64\\bin';
// vswhere puede existir sin las herramientas C++: hay que preguntar por ellas.
const vswhere = `${process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)'}\\Microsoft Visual Studio\\Installer\\vswhere.exe`;
const hayVisualCpp = () => fs.existsSync(vswhere) && spawnSync(vswhere,
  ['-products', '*', '-requires', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64', '-property', 'installationPath'],
  { encoding: 'utf8' }).stdout.trim() !== '';
if (process.platform === 'win32' && fs.existsSync(`${msys}\\gcc.exe`) && !hayVisualCpp()) {
  cargo.push('+stable-x86_64-pc-windows-gnu');
  const clave = Object.keys(env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
  env[clave] = `${msys};${env[clave]}`;
}
const [primero, ...resto] = process.argv.slice(2);
if (primero === 'test') cargo.push('test');
else if (primero === 'simular') cargo.push('run', '--release', '--bin', 'simular', '--', ...resto);
else cargo.push('run', '--release', '--', ...(primero ? [primero, ...resto] : []));
const r = spawnSync('cargo', cargo, { cwd: backend, stdio: 'inherit', env });
if (r.error) console.log('\n  Falta Rust: instálalo desde https://rustup.rs\n');
process.exit(r.status ?? 1);

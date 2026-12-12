import { promises as fs } from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';

// Receives the frames the birth ticker page (/prototypes/birth-ticker) draws
// and joins them into a ProRes 4444 movie that keeps their transparency, for
// laying over the film in Final Cut. The joining is done by Blender's built-in
// encoder (tools/blender/frames_to_mov.py). Dev machines only.

const FRAMES = path.join(process.cwd(), 'tools/blender/film/ticker');
const OUT = path.join(process.cwd(), 'tools/blender/renders/film');
const BLENDER = '/Applications/Blender.app/Contents/MacOS/Blender';
const canWrite = process.env.NODE_ENV !== 'production';
const movie = (name: string) => path.join(OUT, name + '.mov');
const safe = (name: string | null) => (name && /^[a-z0-9-]{1,60}$/.test(name) ? name : null);

export const dynamic = 'force-dynamic';

// ?start=1 empties the frame folder. ?frame=12 (body: a PNG) saves one frame.
// ?finish=<name>&fps=24 joins them into tools/blender/renders/film/<name>.mov.
export async function POST(request: Request) {
  if (!canWrite) return Response.json({ error: 'Exporting only works in local dev.' }, { status: 403 });
  const q = new URL(request.url).searchParams;
  if (q.has('start')) {
    await fs.rm(FRAMES, { recursive: true, force: true });
    await fs.mkdir(FRAMES, { recursive: true });
    return Response.json({ ok: true });
  }
  if (q.has('frame')) {
    const n = Number(q.get('frame'));
    if (!Number.isInteger(n) || n < 0 || n > 9999) return Response.json({ error: 'Unexpected frame number.' }, { status: 400 });
    await fs.writeFile(path.join(FRAMES, 'f' + String(n).padStart(4, '0') + '.png'), Buffer.from(await request.arrayBuffer()));
    return Response.json({ ok: true });
  }
  const name = safe(q.get('finish'));
  if (!name) return Response.json({ error: 'Unexpected file name.' }, { status: 400 });
  const fps = Math.min(120, Math.max(1, Math.round(Number(q.get('fps')) || 24)));
  await fs.mkdir(OUT, { recursive: true });
  try {
    await promisify(execFile)(BLENDER, ['-b', '--factory-startup', '-P', path.join(process.cwd(), 'tools/blender/frames_to_mov.py'), '--', FRAMES, movie(name), String(fps)], { maxBuffer: 64 * 1024 * 1024 });
    const { size } = await fs.stat(movie(name));
    return Response.json({ file: path.relative(process.cwd(), movie(name)), bytes: size });
  } catch (err) {
    return Response.json({ error: 'Could not join the frames into a movie: ' + String((err as Error)?.message || err).slice(0, 400) }, { status: 500 });
  }
}

// ?file=<name> downloads the movie.
export async function GET(request: Request) {
  if (!canWrite) return Response.json({ error: 'Only in local dev.' }, { status: 403 });
  const name = safe(new URL(request.url).searchParams.get('file'));
  if (!name) return Response.json({ error: 'Unexpected file name.' }, { status: 400 });
  try {
    const data = await fs.readFile(movie(name));
    return new Response(new Uint8Array(data), { headers: { 'Content-Type': 'video/quicktime', 'Content-Disposition': `attachment; filename="${name}.mov"` } });
  } catch {
    return Response.json({ error: 'No such movie yet.' }, { status: 404 });
  }
}

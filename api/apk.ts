import fs from 'fs';
import path from 'path';
import type { IncomingMessage, ServerResponse } from 'http';

export default function handler(
  _req: IncomingMessage,
  res: ServerResponse & {
    status: (code: number) => typeof res;
    json: (body: unknown) => void;
    setHeader: (name: string, value: string) => void;
    writeHead: (code: number, headers: Record<string, string>) => void;
    end: (chunk?: unknown) => void;
  }
) {
  const localCandidates = [
    path.resolve(process.cwd(), 'public/Godelivery.apk'),
    path.resolve(process.cwd(), 'public/app-debug.apk')
  ];
  const localApk = localCandidates.find((p) => fs.existsSync(p));
  if (localApk) {
    const stat = fs.statSync(localApk);
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="Godelivery.apk"');
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    fs.createReadStream(localApk).pipe(res);
    return;
  }

  const owner = process.env.VERCEL_GIT_REPO_OWNER || '';
  const slug = process.env.VERCEL_GIT_REPO_SLUG || '';
  const configuredUrl =
    process.env.VITE_APK_DOWNLOAD_URL ||
    (owner && slug
      ? `https://github.com/${owner}/${slug}/releases/download/apk-latest/Godelivery.apk`
      : '');

  if (configuredUrl) {
    res.writeHead(302, {
      Location: configuredUrl,
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Access-Control-Allow-Origin': '*'
    });
    res.end();
    return;
  }

  res.status(404).json({
    error: 'Godelivery.apk no encontrado todavía. Ejecuta git push para generarlo en GitHub Releases.'
  });
}

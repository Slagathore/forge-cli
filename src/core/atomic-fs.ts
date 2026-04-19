import { open, rename, unlink } from 'fs/promises';
import { dirname, join } from 'path';
import { randomUUID } from 'crypto';

export async function atomicWriteFile(
  targetPath: string,
  content: string | Buffer,
  encoding: BufferEncoding = 'utf8',
): Promise<void> {
  const dir = dirname(targetPath);
  const tempPath = join(dir, `.forge-tmp-${randomUUID()}`);

  let handle: Awaited<ReturnType<typeof open>> | undefined;

  try {
    handle = await open(tempPath, 'w');
    if (typeof content === 'string') {
      await handle.writeFile(content, encoding);
    } else {
      await handle.writeFile(content);
    }

    await handle.sync();
    await handle.close();
    handle = undefined;

    await rename(tempPath, targetPath);

    try {
      const dirHandle = await open(dir, 'r');
      await dirHandle.sync();
      await dirHandle.close();
    } catch {
      // TODO: Decide if we should log a warning for unsupported dir fsync.
    }
  } catch (err) {
    if (handle) {
      await handle.close();
    }
    try {
      await unlink(tempPath);
    } catch {
      // Ignore cleanup errors
    }
    throw err;
  }
}

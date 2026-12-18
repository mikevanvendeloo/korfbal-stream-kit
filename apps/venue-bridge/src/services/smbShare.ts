import path from 'node:path';
import smb2 from '@awo00/smb2';
import {logger} from '../logger';
import {StatsError} from './statsErrors';

/**
 * The statistics PC's share read by the bridge itself over SMB 2 (STATS_SMB_SHARE), instead of a folder that
 * Docker mounts. A mount that fails keeps the container from starting; this connection is made on demand, so the
 * bridge starts without the PC and picks the share up as soon as the PC answers. The guards around it (port probe,
 * deadline, skip window, local copy) are those of mdbFile.ts.
 */
export type SmbShare = {host: string; share: string; folder: string};
export type SmbLogin = {username: string; password: string; domain: string};
export type FileStamp = {mtimeMs: number; size: number};

/** `//host/share[/folder]`, `\\host\share[\folder]` or `smb://host/share[/folder]`; null when it is not one. */
export function parseSmbShare(value: string): SmbShare | null {
  const parts = value.trim().replace(/^smb:/i, '').replace(/\\/g, '/').replace(/^\/\//, '').split('/').filter(Boolean);
  if (!/^(\/\/|\\\\|smb:\/\/)/i.test(value.trim()) || parts.length < 2) return null;
  const [host, share, ...folder] = parts;
  if (!/^[a-z0-9.-]+$/i.test(host) || folder.some((p) => p === '..' || p === '.')) return null;
  return {host, share, folder: folder.join('/')};
}

type Tree = Awaited<ReturnType<Awaited<ReturnType<InstanceType<typeof smb2.Client>['authenticate']>>['connectTree']>>;
type Connection = {client: InstanceType<typeof smb2.Client>; tree: Tree};

/** One connection, made on demand and dropped on any failure (the next operation connects again). */
let connection: Promise<Connection> | null = null;

function drop(reason: string): void {
  const current = connection;
  connection = null;
  current?.then(({client}) => {
    client.socket?.destroy();
    client.connected = false;
  }, () => undefined);
  logger.debug('Statistics share connection dropped', {reason});
}

async function connect(share: SmbShare, login: SmbLogin, timeoutMs: number): Promise<Connection> {
  const client = new smb2.Client(share.host, {connectTimeout: timeoutMs, requestTimeout: timeoutMs});
  // The library prints socket errors to the console; a failing request rejects anyway
  client.onError = (err: Error) => logger.debug('Statistics share socket error', {error: err.message});
  try {
    const session = await client.authenticate(login);
    const tree = await session.connectTree(share.share);
    logger.info('Statistics share connected', {host: share.host, share: share.share});
    return {client, tree};
  } catch (err) {
    client.socket?.destroy();
    throw err;
  }
}

type Cancel = {cancelled: boolean};

/**
 * One operation on the share within timeoutMs in total (the library only times single requests, and a large file
 * is many of them): past the deadline the connection is dropped, so the work stops and the next try connects again.
 */
async function withTree<T>(share: SmbShare, login: SmbLogin, timeoutMs: number, work: (tree: Tree, cancel: Cancel) => Promise<T>): Promise<T> {
  const cancel: Cancel = {cancelled: false};
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      cancel.cancelled = true;
      drop('deadline');
      reject(new StatsError(504, 'De gedeelde map antwoordt niet'));
    }, timeoutMs);
  });
  const run = async () => {
    connection ??= connect(share, login, timeoutMs);
    try {
      return await work((await connection).tree, cancel);
    } catch (err) {
      // A missing file or a refused size is an answer, not a broken connection
      if (!(err instanceof StatsError) && !cancel.cancelled) drop(err instanceof Error ? err.message : 'failure');
      throw err;
    }
  };
  try {
    return await Promise.race([run(), deadline]);
  } finally {
    clearTimeout(timer);
  }
}

const inShare = (share: SmbShare, relative: string) => path.posix.join(share.folder, relative.replace(/\\/g, '/'));
const notFound = () => new StatsError(404, 'Het statistiekenbestand is niet gevonden');
/** STATUS_OBJECT_NAME_NOT_FOUND and STATUS_OBJECT_PATH_NOT_FOUND */
const NOT_FOUND_STATUSES = new Set([0xc0000034, 0xc000003a]);

async function stampOn(tree: Tree, file: string): Promise<FileStamp> {
  const name = path.posix.basename(file).toLowerCase();
  const folder = path.posix.dirname(file);
  const entries = await tree.readDirectory(folder === '.' ? '' : folder).catch((err: unknown) => {
    // A missing folder (a team that is not there) is a missing file; anything else is a failing share
    if (NOT_FOUND_STATUSES.has(Number((err as {header?: {status?: number}})?.header?.status))) throw notFound();
    throw err;
  });
  const entry = entries.find((e) => e.type === 'File' && e.filename.toLowerCase() === name);
  if (!entry) throw notFound();
  return {mtimeMs: entry.lastWriteTime.getTime(), size: Number(entry.fileSize)};
}

/** Modification time and size of a file on the share (the path is checked by the caller). */
export function smbStamp(share: SmbShare, login: SmbLogin, relative: string, timeoutMs: number): Promise<FileStamp> {
  return withTree(share, login, timeoutMs, (tree) => stampOn(tree, inShare(share, relative)));
}

/** A file on the share, refused when larger than maxBytes (the path is checked by the caller). */
export function smbRead(share: SmbShare, login: SmbLogin, relative: string, maxBytes: number, timeoutMs: number): Promise<Buffer> {
  return withTree(share, login, timeoutMs, async (tree, cancel) => {
    const file = inShare(share, relative);
    const tooLarge = () => new StatsError(400, 'Het statistiekenbestand is te groot');
    if ((await stampOn(tree, file)).size > maxBytes) throw tooLarge();
    // In chunks with our own limit: the library's readFile allocates whatever size the server reports at open time
    const stream = await tree.createFileReadStream(file);
    const chunks: Buffer[] = [];
    let total = 0;
    try {
      for await (const chunk of stream) {
        if (cancel.cancelled) break;
        total += (chunk as Buffer).length;
        if (total > maxBytes) throw tooLarge();
        chunks.push(chunk as Buffer);
      }
    } finally {
      stream.destroy(); // closes the file on the share
    }
    return Buffer.concat(chunks, total);
  });
}

/** For tests and a changed configuration: forget the connection. */
export function resetSmbConnection(): void {
  if (connection) drop('reset');
}

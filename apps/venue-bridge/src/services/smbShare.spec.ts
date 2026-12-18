import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {config, loadConfig, setConfigForTests, shareConfigured} from '../config';
import {copyFileName, databaseStatus, readStatsFile, resetShareForTests, setShareTimings, setSmbProbe} from './mdbFile';
import {parseSmbShare, resetSmbConnection} from './smbShare';

/** An in-memory statistics PC: files by path inside the share, and whether the PC is on. */
const pc = vi.hoisted(() => ({
  on: true,
  files: new Map<string, {data: Buffer; mtime: Date}>(),
  clients: 0,
  reads: 0,
  /** Size the PC reports when the file is opened (a file that grew after the directory look), and a PC that stops answering mid-read */
  grownTo: null as number | null,
  hangReads: false,
  logins: [] as Array<{host: string; share: string; username: string}>,
}));

vi.mock('@awo00/smb2', async () => {
  const {Readable} = await import('node:stream');
  const notFound = () => Object.assign(new Error('not found'), {header: {status: 0xc000003a}});
  class Client {
    socket = {destroy: () => undefined};
    connected = false;
    onError: (err: Error) => void = () => undefined;
    constructor(public host: string) {
      pc.clients += 1;
    }
    async authenticate(login: {username: string}) {
      if (!pc.on) throw new Error('connect_timeout');
      this.connected = true;
      return {
        connectTree: async (share: string) => {
          pc.logins.push({host: this.host, share, username: login.username});
          return {
            readDirectory: async (folder: string) => {
              if (!pc.on) throw new Error('request_timeout');
              const inFolder = [...pc.files.entries()].filter(([p]) => path.posix.dirname(p) === (folder || '.'));
              if (!inFolder.length) throw notFound();
              return inFolder.map(([p, f]) => ({type: 'File', filename: path.posix.basename(p), lastWriteTime: f.mtime, fileSize: BigInt(f.data.length)}));
            },
            createFileReadStream: async (p: string) => {
              if (!pc.on) throw new Error('request_timeout');
              pc.reads += 1;
              const f = pc.files.get(p);
              if (!f) throw notFound();
              const size = pc.grownTo ?? f.data.length;
              return Readable.from((async function* chunks() {
                for (let offset = 0; offset < size; offset += 64 * 1024) {
                  if (pc.hangReads) await new Promise(() => undefined);
                  yield offset < f.data.length ? f.data.subarray(offset, offset + 64 * 1024) : Buffer.alloc(Math.min(64 * 1024, size - offset));
                }
              })());
            },
          };
        },
      };
    }
  }
  return {default: {Client}, Client};
});

describe('statistics share over SMB (STATS_SMB_SHARE)', () => {
  let assets: string;
  const original = {...config};

  beforeEach(() => {
    assets = fs.mkdtempSync(path.join(os.tmpdir(), 'stats-smb-'));
    pc.on = true;
    pc.files.clear();
    pc.files.set('F2/WEDSTRIJDEN.mdb', {data: Buffer.from('first'), mtime: new Date('2026-12-18T10:00:00Z')});
    pc.clients = 0;
    pc.reads = 0;
    pc.grownTo = null;
    pc.hangReads = false;
    pc.logins = [];
    setConfigForTests({
      statsDir: '', smbShare: parseSmbShare('//10.12.5.8/KL2627'), smbLogin: {username: 'guest', password: '', domain: ''},
      copyDir: assets, mdbPath: 'F2/WEDSTRIJDEN.mdb', mdbEnabled: true, keepCopy: true, shareHost: null, pageUrl: null,
    });
    setShareTimings(3000, 5000);
    resetShareForTests();
    resetSmbConnection();
    setSmbProbe(async () => ({ok: pc.on, ms: pc.on ? 1 : null}));
  });
  afterEach(() => {
    resetShareForTests();
    resetSmbConnection();
    setSmbProbe(null);
    setConfigForTests(original);
    fs.rmSync(assets, {recursive: true, force: true});
  });

  it('parses the share in its usual spellings and refuses anything else', () => {
    expect(parseSmbShare('//10.12.5.8/F2')).toEqual({host: '10.12.5.8', share: 'F2', folder: ''});
    expect(parseSmbShare('\\\\stats-pc\\KL2627\\seizoen')).toEqual({host: 'stats-pc', share: 'KL2627', folder: 'seizoen'});
    expect(parseSmbShare('smb://10.12.5.8/F2')).toEqual({host: '10.12.5.8', share: 'F2', folder: ''});
    for (const bad of ['', '10.12.5.8/F2', '//10.12.5.8', '//host/share/../x', '//ho st/share', '/stats']) expect(parseSmbShare(bad), bad).toBeNull();
  });

  it('takes the share and login from the environment, refuses a malformed share, and prefers it over STATS_DIR', () => {
    const loaded = loadConfig({STATS_SMB_SHARE: '//10.12.5.8/F2', STATS_DIR: '/stats'});
    expect(loaded.smbShare).toEqual({host: '10.12.5.8', share: 'F2', folder: ''});
    expect(loaded.smbLogin).toEqual({username: 'guest', password: '', domain: ''});
    expect(shareConfigured(loaded)).toBe(true);
    expect(loadConfig({}).smbShare).toBeNull();
    expect(loadConfig({STATS_SMB_USERNAME: ''}).smbLogin.username).toBe('guest');
    expect(() => loadConfig({STATS_SMB_SHARE: 'F2'})).toThrow(/STATS_SMB_SHARE/);
  });

  it('reads the file over SMB as guest, probes the share host and keeps a local copy', async () => {
    const read = await readStatsFile('F2/WEDSTRIJDEN.mdb');
    expect(read).toMatchObject({source: 'share', stamp: `${Date.parse('2026-12-18T10:00:00Z')}:5`});
    expect(read.buffer.toString()).toBe('first');
    expect(pc.logins).toEqual([{host: '10.12.5.8', share: 'KL2627', username: 'guest'}]);
    expect(fs.readFileSync(path.join(assets, copyFileName('F2/WEDSTRIJDEN.mdb')), 'utf8')).toBe('first');
    expect(databaseStatus()).toMatchObject({hostReachable: true, fileBytes: 5});
  });

  it('reuses one connection for later reads', async () => {
    await readStatsFile('F2/WEDSTRIJDEN.mdb');
    await readStatsFile('F2/WEDSTRIJDEN.mdb');
    expect(pc.clients).toBe(1);
  });

  it('answers from the local copy while the PC is off, and reads the share again once it is back', async () => {
    await readStatsFile('F2/WEDSTRIJDEN.mdb');
    pc.on = false;
    resetShareForTests();
    const whileOff = await readStatsFile('F2/WEDSTRIJDEN.mdb');
    expect(whileOff.source).toBe('copy');

    pc.on = true;
    pc.files.set('F2/WEDSTRIJDEN.mdb', {data: Buffer.from('second'), mtime: new Date('2026-12-18T11:00:00Z')});
    resetShareForTests(); // the skip window has passed
    const back = await readStatsFile('F2/WEDSTRIJDEN.mdb');
    expect(back.source).toBe('share');
    expect(back.buffer.toString()).toBe('second');
  });

  it('starts without the PC: no connection, a 503 without a copy, and connects as soon as the PC answers', async () => {
    pc.on = false;
    await expect(readStatsFile('F2/WEDSTRIJDEN.mdb')).rejects.toMatchObject({status: 503});
    expect(pc.clients).toBe(0);

    pc.on = true;
    resetShareForTests();
    await expect(readStatsFile('F2/WEDSTRIJDEN.mdb')).resolves.toMatchObject({source: 'share'});
  });

  it('drops a broken connection and connects again on the next try', async () => {
    await readStatsFile('F2/WEDSTRIJDEN.mdb');
    // The PC answers the probe, but the old connection is gone (e.g. the PC restarted)
    setSmbProbe(async () => ({ok: true, ms: 1}));
    pc.on = false;
    resetShareForTests();
    await readStatsFile('F2/WEDSTRIJDEN.mdb'); // the copy
    pc.on = true;
    resetShareForTests();
    await expect(readStatsFile('F2/WEDSTRIJDEN.mdb')).resolves.toMatchObject({source: 'share'});
    expect(pc.clients).toBe(2);
  });

  it('refuses paths outside the share and wrong extensions without touching it', async () => {
    for (const rel of ['../x.mdb', '/etc/x.mdb', '\\\\other\\share\\x.mdb', 'C:\\x.mdb', 'F2/notes.txt']) {
      await expect(readStatsFile(rel), rel).rejects.toMatchObject({status: 400});
    }
    expect(pc.clients).toBe(0);
  });

  it('refuses a file over the size limit without reading it', async () => {
    pc.files.set('F2/WEDSTRIJDEN.mdb', {data: Buffer.alloc(51 * 1024 * 1024), mtime: new Date()});
    await expect(readStatsFile('F2/WEDSTRIJDEN.mdb')).rejects.toMatchObject({status: 400});
    expect(pc.reads).toBe(0);
  });

  it('stops reading a file that grew past the limit after the directory look', async () => {
    pc.grownTo = 51 * 1024 * 1024;
    await expect(readStatsFile('F2/WEDSTRIJDEN.mdb')).rejects.toMatchObject({status: 400});
  });

  it('gives up a read that takes longer than the deadline in total, and connects again afterwards', async () => {
    setShareTimings(200, 50);
    await readStatsFile('F2/WEDSTRIJDEN.mdb'); // connected, copy written
    pc.hangReads = true;
    pc.files.set('F2/WEDSTRIJDEN.mdb', {data: Buffer.from('second'), mtime: new Date('2026-12-18T11:00:00Z')});
    resetShareForTests();
    const started = Date.now();
    await expect(readStatsFile('F2/WEDSTRIJDEN.mdb')).resolves.toMatchObject({source: 'copy'});
    expect(Date.now() - started).toBeLessThan(1500);
    pc.hangReads = false;
    resetShareForTests();
    await expect(readStatsFile('F2/WEDSTRIJDEN.mdb')).resolves.toMatchObject({source: 'share'});
    expect(pc.clients).toBe(2);
  });

  it('treats a missing team folder as a missing file: the copy of that file answers, or a 503', async () => {
    await expect(readStatsFile('F9/WEDSTRIJDEN.mdb')).rejects.toMatchObject({status: 503});
    expect(pc.clients).toBe(1);
  });
});

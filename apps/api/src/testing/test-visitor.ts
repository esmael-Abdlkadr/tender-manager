import type { Upload } from '@tender/contract';

export class TestVisitor {
  private constructor(
    private readonly baseUrl: string,
    readonly cookie: string,
  ) {}

  static async start(baseUrl: string): Promise<TestVisitor> {
    const response = await fetch(`${baseUrl}/api/visitors`, { method: 'POST' });
    return new TestVisitor(baseUrl, readCookie(response));
  }

  request(path: string, init: RequestInit = {}): Promise<Response> {
    return fetch(`${this.baseUrl}/api/${path}`, { ...init, headers: { cookie: this.cookie } });
  }

  upload(file: File): Promise<Response> {
    const body = new FormData();
    body.set('file', file);
    return this.request('uploads', { method: 'POST', body });
  }

  async listUploads(): Promise<Upload[]> {
    const response = await this.request('uploads');
    return (await response.json()) as Upload[];
  }
}

export function readCookie(response: Response): string {
  const [cookie = ''] = response.headers.getSetCookie();
  return cookie.split(';', 1)[0] ?? '';
}

export function pdf(name = 'notice.pdf', byteSize = 64): File {
  return new File(['%PDF-1.7'.padEnd(byteSize)], name, { type: 'application/pdf' });
}

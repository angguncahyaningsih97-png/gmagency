import backend from '../.server-build/server.cjs';

const app = backend.default ?? backend;

export default function handler(req: any, res: any) {
  const url = new URL(req.url || '/', 'http://localhost');
  const route = url.searchParams.get('__path');
  if (route !== null) {
    url.searchParams.delete('__path');
    req.url = '/api/' + route + (url.search ? url.search : '');
  }
  return app(req, res);
}

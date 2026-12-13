// Task 4 asks the Angular app to talk to the API through a DataService.
// `core/api.ts` holds the transport itself (access token, one refresh on 401,
// readable errors). This class is the named service the pages use, so both
// names describe the same code instead of two copies of it.
import { api, Query } from '../api';

export class DataService {
  get<T>(path: string, query?: Query): Promise<T> {
    return api.get<T>(path, query);
  }

  post<T>(path: string, body?: unknown): Promise<T> {
    return api.post<T>(path, body);
  }

  put<T>(path: string, body?: unknown): Promise<T> {
    return api.put<T>(path, body);
  }

  patch<T>(path: string, body?: unknown): Promise<T> {
    return api.patch<T>(path, body);
  }

  delete<T>(path: string): Promise<T> {
    return api.delete<T>(path);
  }

  // multipart/form-data: used by the picture uploads
  upload<T>(path: string, form: FormData): Promise<T> {
    return api.upload<T>(path, form);
  }
}

export const data = new DataService();

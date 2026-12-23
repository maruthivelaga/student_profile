const BASE_URL = import.meta.env.VITE_API_URL || '/student_profile/mad';

interface FetchOptions extends RequestInit {
  bodyData?: any;
  isMultipart?: boolean;
  isBackground?: boolean;
}

interface CacheEntry {
  data: any;
  timestamp: number;
}

const apiCache = new Map<string, CacheEntry>();
const CACHE_TTL = 60000; // 60 seconds cache lifetime
const inflightRequests = new Map<string, Promise<any>>();

let activeRequestCount = 0;
type LoadingListener = (loading: boolean, count: number) => void;
const loadingListeners = new Set<LoadingListener>();

export const subscribeLoading = (listener: LoadingListener): (() => void) => {
  loadingListeners.add(listener);
  return () => { loadingListeners.delete(listener); };
};

const notifyLoading = () => {
  const isLoading = activeRequestCount > 0;
  loadingListeners.forEach(listener => listener(isLoading, activeRequestCount));
};

export const triggerFilterLoading = (durationMs = 600) => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('app-filter-loading', { detail: { duration: durationMs } }));
  }
};

export const clearApiCache = (): void => {
  apiCache.clear();
  inflightRequests.clear();
};

export const getCachedData = (endpoint: string): any | null => {
  const url = `${BASE_URL}${endpoint}`;
  const token = localStorage.getItem('accessToken');
  const currentAcademicYear = localStorage.getItem('currentAcademicYear');
  const cacheKey = `GET::${url}::${currentAcademicYear || ''}::${token || ''}`;
  const cached = apiCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data;
  }
  return null;
};

export const apiFetch = async (endpoint: string, options: FetchOptions = {}): Promise<any> => {
  const url = `${BASE_URL}${endpoint}`;
  const method = (options.method || 'GET').toUpperCase();
  const useGetCache = method === 'GET' && options.cache !== 'no-store' && options.cache !== 'reload';
  const isBg = !!options.isBackground;
  
  const headers = new Headers(options.headers || {});
  
  // Attach token
  const token = localStorage.getItem('accessToken');
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  // Attach selected academic year header if present
  const currentAcademicYear = localStorage.getItem('currentAcademicYear');
  if (currentAcademicYear && !headers.has('x-academic-year')) {
    headers.set('x-academic-year', currentAcademicYear);
  }

  // Define cache key incorporating academic year and auth token
  const cacheKey = `${method}::${url}::${currentAcademicYear || ''}::${token || ''}`;

  // If request is GET and cache entry is valid, return it
  if (useGetCache) {
    const cached = apiCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      return cached.data;
    }
    const inflight = inflightRequests.get(cacheKey);
    if (inflight) {
      return inflight;
    }
  } else if (['POST', 'PUT', 'DELETE'].includes(method)) {
    // Invalidate full cache on data modification requests
    clearApiCache();
  }

  // Handle body stringification if not multipart (multer handles multipart boundary automatically)
  let body = options.body;
  if (options.bodyData && !options.isMultipart) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(options.bodyData);
  } else if (options.bodyData && options.isMultipart) {
    body = options.bodyData; // Leave FormData as is
  }

  const fetchOptions: RequestInit = {
    ...options,
    headers,
    body,
  };

  const execute = async () => {
    if (!isBg) {
      activeRequestCount++;
      notifyLoading();
    }
    try {
      let response = await fetch(url, fetchOptions);

      // If token expired, try to refresh
      if (response.status === 401) {
        const refreshToken = localStorage.getItem('refreshToken');
        if (refreshToken) {
          try {
            console.log('🔄 Access token expired. Attempting token refresh...');
            const refreshRes = await fetch(`${BASE_URL}/auth/refresh-token`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ token: refreshToken }),
            });

            if (refreshRes.ok) {
              const refreshData = await refreshRes.json();
              
              // Save new tokens
              localStorage.setItem('accessToken', refreshData.accessToken);
              localStorage.setItem('refreshToken', refreshData.refreshToken);

              // Retry original request with new token
              headers.set('Authorization', `Bearer ${refreshData.accessToken}`);
              response = await fetch(url, { ...fetchOptions, headers });
            } else {
              // Refresh failed, clear localStorage and redirect
              console.warn('❌ Refresh token expired. Logging out user.');
              localStorage.clear();
              window.location.href = '/student_profile/login';
            }
          } catch (refreshErr) {
            console.error('❌ Token refresh process failed:', refreshErr);
          }
        }
      }

      let data: any = {};
      const text = await response.text();
      try {
        data = text ? JSON.parse(text) : {};
      } catch (parseErr) {
        data = { message: text || `HTTP error ${response.status}` };
      }

      if (!response.ok) {
        throw new Error(data.message || 'Something went wrong');
      }

      if (useGetCache) {
        apiCache.set(cacheKey, { data, timestamp: Date.now() });
      }

      return data;
    } catch (error: any) {
      console.error(`API Fetch Error [${endpoint}]:`, error);
      if (error?.name === 'TypeError' && error?.message === 'Failed to fetch') {
        throw new Error('Network error: Unable to connect to server. Please ensure the backend server is running.');
      }
      throw error;
    } finally {
      if (useGetCache) {
        inflightRequests.delete(cacheKey);
      }
      if (!isBg) {
        activeRequestCount = Math.max(0, activeRequestCount - 1);
        notifyLoading();
      }
    }
  };

  if (useGetCache) {
    const promise = execute();
    inflightRequests.set(cacheKey, promise);
    return promise;
  }

  return execute();
};

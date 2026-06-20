const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

interface FetchOptions extends RequestInit {
  bodyData?: any;
  isMultipart?: boolean;
}

export const apiFetch = async (endpoint: string, options: FetchOptions = {}): Promise<any> => {
  const url = `${BASE_URL}${endpoint}`;
  
  const headers = new Headers(options.headers || {});
  
  // Attach token
  const token = localStorage.getItem('accessToken');
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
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
            window.location.href = '/login';
          }
        } catch (refreshErr) {
          console.error('❌ Token refresh process failed:', refreshErr);
        }
      }
    }

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Something went wrong');
    }

    return data;
  } catch (error: any) {
    console.error(`API Fetch Error [${endpoint}]:`, error);
    throw error;
  }
};

import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import { generateId } from '@/utils/id';

const API_BASE_URL = 'https://yukeemc-audio-processor-backend.hf.space';
const REQUEST_TIMEOUT_MS = 300000;

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: REQUEST_TIMEOUT_MS,
  headers: {
    Accept: 'application/json',
  },
});

apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig): InternalAxiosRequestConfig => {
    config.headers.set('X-Request-Id', generateId('req'));
    return config;
  },
  (error: unknown): Promise<never> => Promise.reject(error),
);

apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown): Promise<never> => Promise.reject(error),
);

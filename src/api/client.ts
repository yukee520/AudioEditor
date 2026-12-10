import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import { generateId } from '@/utils/id';

const API_BASE_URL = 'https://api.audio-processor.example.com/v1';
const REQUEST_TIMEOUT_MS = 30000;

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: REQUEST_TIMEOUT_MS,
  headers: {
    'Content-Type': 'application/json',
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
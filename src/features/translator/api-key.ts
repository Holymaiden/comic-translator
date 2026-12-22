import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as SecureStore from 'expo-secure-store';

const STORE_KEY = 'gemini-api-key';
const queryKey = ['api-key'];

export const readApiKey = async () => (await SecureStore.getItemAsync(STORE_KEY)) ?? '';

export const useApiKey = () => useQuery({ queryKey, queryFn: readApiKey });

export function useSaveApiKey() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (value: string) => {
      const key = value.trim();
      if (key) await SecureStore.setItemAsync(STORE_KEY, key);
      else await SecureStore.deleteItemAsync(STORE_KEY);
      return key;
    },
    onSuccess: (key) => client.setQueryData(queryKey, key),
  });
}

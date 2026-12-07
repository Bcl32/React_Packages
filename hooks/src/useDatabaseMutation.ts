import { useRef } from "react";
import { QueryClient, useMutation, useQueryClient, UseMutationResult } from "@tanstack/react-query";
import { buildRequestBody } from "./_buildRequestBody";
import { invalidateEachExcept, putRowInCachedLists } from "./_invalidateEach";
import { ApiError } from "./ApiError";
import { apiFetch } from "./apiFetch";

const post_api = async <TData, TResponse>(
  url: string,
  formData: TData,
  method: string = "POST",
): Promise<TResponse> => {
  // buildRequestBody keeps the JSON default and auto-switches to multipart
  // when formData carries any File/Blob — so AddModelForm can transparently
  // submit file-carrying DTOs too.
  const { body, headers } = buildRequestBody(formData);
  // apiFetch throws ApiError on non-OK responses with status / code / details
  // already parsed off the envelope. Any consumer can branch on
  // `mutation.error.status` or `mutation.error.code` directly.
  const res = await apiFetch(url, { method, headers, body });
  return res.json() as Promise<TResponse>;
};

export { putRowInCachedLists };

export interface DatabaseMutationOptions<TResponse = unknown> {
  /**
   * Called with the server's answer before anything is invalidated. It may
   * write the answer into reads it knows the shape of (`putRowInCachedLists`)
   * and return their urls: those are left stale for their next mount instead
   * of being re-read now. Returning nothing invalidates every key as before.
   */
  onAnswer?: (answer: TResponse, queryClient: QueryClient) => readonly string[] | void;
}

// key_to_invalidate is a list of read urls; each is invalidated as its own key.
export const useDatabaseMutation = <TData = unknown, TResponse = unknown>(
  url: string,
  formData: TData,
  key_to_invalidate: string[],
  method: "POST" | "PATCH" = "POST",
  options?: DatabaseMutationOptions<TResponse>,
): UseMutationResult<TResponse, ApiError, void> => {
  const queryClient = useQueryClient();
  const formDataRef = useRef(formData);
  formDataRef.current = formData;
  const optionsRef = useRef(options);
  optionsRef.current = options;

  return useMutation<TResponse, ApiError, void>({
    mutationFn: () => post_api<TData, TResponse>(url, formDataRef.current, method),
    onSuccess: (answer) => {
      const written = optionsRef.current?.onAnswer?.(answer, queryClient) ?? [];
      invalidateEachExcept(queryClient, key_to_invalidate, written);
    },
  });
};

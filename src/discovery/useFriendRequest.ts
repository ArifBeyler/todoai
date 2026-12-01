import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export function useFriendRequest(recipientId: string) {
  const client = useQueryClient();
  const key = ["pilot-friend-request", recipientId];
  const storageKey = "dayframe:pilot:requests:" + recipientId;
  const read = useQuery({
    queryKey: key,
    queryFn: async () => Boolean(await AsyncStorage.getItem(storageKey)),
  });
  const send = useMutation({
    mutationFn: async () => {
      if (!(await AsyncStorage.getItem(storageKey))) {
        await AsyncStorage.setItem(
          storageKey,
          JSON.stringify({
            recipientId,
            status: "pending",
            createdAt: new Date().toISOString(),
          }),
        );
      }
    },
    onSuccess: () => client.setQueryData(key, true),
  });
  return {
    sent: read.data === true,
    loading: read.isPending || send.isPending,
    failed: read.isError || send.isError,
    submit: () => (read.isError ? void read.refetch() : send.mutate()),
  };
}

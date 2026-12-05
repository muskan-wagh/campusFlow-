import { useNetInfo } from "@react-native-community/netinfo";

export type NetworkStatus = {
  online: boolean;
  known: boolean;
  connectionType: string | null;
};

export function useNetworkStatus(): NetworkStatus {
  const netInfo = useNetInfo();
  const known = netInfo.isConnected !== null && netInfo.isConnected !== undefined;
  const online = netInfo.isConnected !== false && netInfo.isInternetReachable !== false;
  return { online, known, connectionType: netInfo.type ?? null };
}

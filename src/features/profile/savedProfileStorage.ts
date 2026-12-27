import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "../../lib/supabase";

export interface ProfilePreferences {
  fullName: string;
  phoneNumber: string;
}

export interface SavedAddress {
  id: string;
  label: string;
  address: string;
}

const profileKey = (userId: string) => `pjlaundry_profile_${userId}`;
const addressesKey = (userId: string) => `pjlaundry_addresses_${userId}`;

async function readMetadata(userId: string): Promise<Record<string, unknown>> {
  if (!supabase) throw new Error("Layanan profil belum tersedia.");
  const { data, error } = await supabase.auth.getUser();
  if (error || data.user?.id !== userId) throw new Error("Profil tidak dapat dimuat.");
  return data.user.user_metadata ?? {};
}

async function saveMetadata(userId: string, values: Record<string, unknown>) {
  if (!supabase) throw new Error("Layanan profil belum tersedia.");
  const { data } = await supabase.auth.getSession();
  if (data.session?.user.id !== userId) throw new Error("Silakan masuk kembali.");
  const { error } = await supabase.auth.updateUser({ data: values });
  if (error) throw error;
}

export async function getProfilePreferences(userId: string): Promise<ProfilePreferences> {
  const metadata = await readMetadata(userId);
  const local = await AsyncStorage.getItem(profileKey(userId));
  const profile = (metadata.laundry_profile ?? (local ? JSON.parse(local) : {})) as Partial<ProfilePreferences>;
  if (!metadata.laundry_profile && local) {
    await saveMetadata(userId, { laundry_profile: profile });
  }
  return { fullName: profile.fullName ?? "", phoneNumber: profile.phoneNumber ?? "" };
}

export async function saveProfilePreferences(userId: string, prefs: ProfilePreferences) {
  await saveMetadata(userId, { laundry_profile: prefs });
  await AsyncStorage.setItem(profileKey(userId), JSON.stringify(prefs));
}

export async function getSavedAddresses(userId: string): Promise<SavedAddress[]> {
  const metadata = await readMetadata(userId);
  const local = await AsyncStorage.getItem(addressesKey(userId));
  const addresses = metadata.laundry_addresses ?? (local ? JSON.parse(local) : []);
  if (!Array.isArray(addresses)) return [];
  if (!metadata.laundry_addresses && local) {
    await saveMetadata(userId, { laundry_addresses: addresses });
  }
  return addresses as SavedAddress[];
}

async function saveAddresses(userId: string, addresses: SavedAddress[]) {
  await saveMetadata(userId, { laundry_addresses: addresses });
  await AsyncStorage.setItem(addressesKey(userId), JSON.stringify(addresses));
  return addresses;
}

export async function addSavedAddress(userId: string, label: string, address: string) {
  const existing = await getSavedAddresses(userId);
  return saveAddresses(userId, [
    { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      label: label.trim() || "Alamat", address: address.trim() },
    ...existing,
  ]);
}

export async function removeSavedAddress(userId: string, addressId: string) {
  const existing = await getSavedAddresses(userId);
  return saveAddresses(userId, existing.filter((item) => item.id !== addressId));
}

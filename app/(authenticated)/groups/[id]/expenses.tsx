import { View, Text } from 'react-native';

/**
 * Expenses stub (Phase 3 target). The D-19 tab bar disables the Expenses tab
 * so this route is unreachable by tap; however, a user can paste
 * `/groups/{id}/expenses` into the browser URL bar (web build) and Expo
 * Router would 404 without this file. Renders a plain centered message.
 */
export default function Expenses() {
  return (
    <View className="flex-1 items-center justify-center p-lg">
      <Text className="text-body text-text-secondary">Coming soon in Phase 3</Text>
    </View>
  );
}

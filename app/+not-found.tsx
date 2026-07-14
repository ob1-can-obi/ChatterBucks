import { router } from 'expo-router';
import { View, Text } from 'react-native';
import { Screen } from '@/components/primitives/Screen';
import { Button } from '@/components/primitives/Button';

/**
 * Expo Router 404 fallback (not-found convention).
 * Rendered whenever a URL doesn't match any file-based route.
 */
export default function NotFound() {
  return (
    <Screen title="Not found">
      <View className="flex-1 items-center justify-center px-6">
        <Text className="text-heading text-text-primary mb-6">This page doesn't exist.</Text>
        <Button variant="primary" onPress={() => router.replace('/')} testID="not-found-home">
          <Text className="text-body text-dominant font-semibold">Go home</Text>
        </Button>
      </View>
    </Screen>
  );
}

const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

// Exclude colocated .test.tsx files under app/ from Metro/Expo Router bundling.
// Without this, files like app/(authenticated)/_layout.test.tsx collide with
// _layout.tsx on the same route. Jest reads them via its own transformer.
config.resolver.blockList = [/.*\.test\.(ts|tsx|js|jsx)$/];

module.exports = withNativeWind(config, { input: './global.css' });

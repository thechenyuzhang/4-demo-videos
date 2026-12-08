import { Tabs } from 'expo-router/js-tabs';

import { TabBar } from '@/components/TabBar';
import { C } from '@/lib/theme';

export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: C.cream } }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="orders" />
      <Tabs.Screen name="cart" />
      <Tabs.Screen name="me" />
    </Tabs>
  );
}

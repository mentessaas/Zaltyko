import type { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useClub } from '@/lib/ui/theme';

import { Words } from './controls';
import { Icon, type IconName } from './Icon';

type BarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** How much it covers, over the safe area. */
export const TAB_BAR = 74;

/** By the name of its route: the ones that are not here are not in the menu. */
export type MenuItems = Readonly<Record<string, { label: string; icon: IconName; news?: boolean }>>;

/** The menu of the club, under the thumb: the same as on the phone's web. */
export function TabBar({ state, navigation, items }: BarProps & { items: MenuItems }) {
  const club = useClub();
  const { bottom } = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="tablist"
      style={{
        position: 'absolute',
        left: 10,
        right: 10,
        bottom: Math.max(bottom, 10),
        flexDirection: 'row',
        borderRadius: 24,
        borderCurve: 'continuous',
        borderWidth: 1,
        borderColor: club.line,
        padding: 6,
        backgroundColor: club.bg,
        boxShadow: '0 10px 30px #0b0d2030',
      }}
    >
      {state.routes.map((route, index) => {
        const item = items[route.name];
        if (!item) return null;
        const here = state.index === index;
        const color = here ? club.bg : club.soft;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: here }}
            accessibilityLabel={item.news ? `${item.label}, hay algo nuevo` : item.label}
            onPress={() => {
              const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!here && !event.defaultPrevented) navigation.navigate(route.name);
            }}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: 54,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 1,
              borderRadius: 18,
              borderCurve: 'continuous',
              backgroundColor: here ? club.ink : pressed ? club.fill : 'transparent',
            })}
          >
            <View>
              <Icon name={item.icon} color={color} />
              {item.news ? (
                <View
                  style={{
                    position: 'absolute',
                    top: -3,
                    right: -5,
                    width: 11,
                    height: 11,
                    borderRadius: 6,
                    borderWidth: 2,
                    borderColor: here ? club.ink : club.bg,
                    backgroundColor: club.due,
                  }}
                />
              ) : null}
            </View>
            <Words
              size={13.5}
              weight="semi"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
              maxFontSizeMultiplier={1.15}
              style={{ color }}
            >
              {item.label}
            </Words>
          </Pressable>
        );
      })}
    </View>
  );
}

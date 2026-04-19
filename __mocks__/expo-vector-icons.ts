/**
 * Manual mock for @expo/vector-icons.
 * Each icon family is rendered as a simple host string so React Native tests
 * can assert on icon names without loading expo-font / expo-modules-core.
 */
import React from 'react';

type IconProps = {
  name?: string;
  size?: number;
  color?: string;
  accessibilityLabel?: string;
};

const makeIcon = (family: string) => {
  const Icon = (props: IconProps) =>
    React.createElement(family, { ...props, testID: `icon-${family}-${props.name ?? ''}` });
  Icon.displayName = family;
  return Icon;
};

export const Feather = makeIcon('Feather');
export const MaterialCommunityIcons = makeIcon('MaterialCommunityIcons');
export const MaterialIcons = makeIcon('MaterialIcons');
export const Ionicons = makeIcon('Ionicons');
export const FontAwesome = makeIcon('FontAwesome');
export const FontAwesome5 = makeIcon('FontAwesome5');
export const AntDesign = makeIcon('AntDesign');
export const Entypo = makeIcon('Entypo');
export const EvilIcons = makeIcon('EvilIcons');
export const Foundation = makeIcon('Foundation');
export const Octicons = makeIcon('Octicons');
export const SimpleLineIcons = makeIcon('SimpleLineIcons');
export const Zocial = makeIcon('Zocial');

export default {
  Feather,
  MaterialCommunityIcons,
  MaterialIcons,
  Ionicons,
  FontAwesome,
  FontAwesome5,
  AntDesign,
  Entypo,
  EvilIcons,
  Foundation,
  Octicons,
  SimpleLineIcons,
  Zocial,
};

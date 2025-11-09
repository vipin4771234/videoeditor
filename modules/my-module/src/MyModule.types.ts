import type { StyleProp, ViewStyle } from 'react-native';

// Event payload for view-level "onLoad" event
export type OnLoadEventPayload = {
  url: string;
};

// Event payload for module-level "onChange" event
export type ChangeEventPayload = {
  value?: string;
  progress?: number | string; // Kotlin sends progressHolder.progress (float)
};

// All events emitted by your module
export type MyModuleEvents = {
  onChange: (event: ChangeEventPayload) => void;
};

// Props for your custom view component
export type MyModuleViewProps = {
  url: string;
  onLoad?: (event: { nativeEvent: OnLoadEventPayload }) => void;
  style?: StyleProp<ViewStyle>;
};

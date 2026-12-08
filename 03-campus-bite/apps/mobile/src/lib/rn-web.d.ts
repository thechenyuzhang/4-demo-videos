import 'react-native';

declare module 'react-native' {
  interface ViewProps {
    /** react-native-web renders this as data-* attributes (used by the demo recorder). */
    dataSet?: Record<string, string | number | boolean | undefined>;
  }
  interface TextProps {
    dataSet?: Record<string, string | number | boolean | undefined>;
  }
  interface TextInputProps {
    dataSet?: Record<string, string | number | boolean | undefined>;
  }
  interface PressableProps {
    dataSet?: Record<string, string | number | boolean | undefined>;
  }
}

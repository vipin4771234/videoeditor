import { requireNativeModule, NativeModule } from 'expo-modules-core';
import type { MyModuleEvents } from './MyModule.types';

declare class MyModule extends NativeModule<MyModuleEvents> {
  PI: number;
  hello(): string;
  setValueAsync(value: string): Promise<void>;

  transformVideo(
    uri: string,
    start: number,
    end: number,
    overlayText?: string,
    color?: number,
    fontSize?: number,
    x?: number,
    y?: number
  ): Promise<void>;
}

export default requireNativeModule<MyModule>('MyModule');

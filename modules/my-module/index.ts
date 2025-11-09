import { EventEmitter, requireNativeModule } from 'expo-modules-core';
import type { ChangeEventPayload, MyModuleEvents } from './src/MyModule.types';

const MyModule = requireNativeModule('MyModule');

export { default as MyModuleView } from './src/MyModuleView';
export * from './src/MyModule.types';

export async function transformVideo(
  uri: string,
  start: number,
  end: number,
  overlayText?: string,
  color?: number,
  fontSize?: number,
  x?: number,
  y?: number
): Promise<void> {
  return await MyModule.transformVideo(
    uri,
    start,
    end,
    overlayText,
    color ?? 0xff000000,
    fontSize ?? 24,
    x ?? 0,
    y ?? 0
  );
}

const emitter = new EventEmitter<MyModuleEvents>(MyModule);

export function addChangeListener(
  listener: (event: ChangeEventPayload) => void
) {
  return emitter.addListener('onChange', listener);
}

export default MyModule;

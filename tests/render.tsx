export * from "@testing-library/react";
import {
  render as rtlRender,
  type RenderOptions,
} from "@testing-library/react";
import { AuthContext } from "../src/auth.js";
import type { ReactNode } from "react";
export const render = (ui: ReactNode, options?: RenderOptions) =>
  rtlRender(
    <AuthContext.Provider
      value={{ session: null, can: () => true, logout: () => {} }}
    >
      {ui}
    </AuthContext.Provider>,
    options,
  );

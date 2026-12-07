import { useContext } from "react";
import AppContext from "./appContextStore";

export function useApp() {
    return useContext(AppContext);
}

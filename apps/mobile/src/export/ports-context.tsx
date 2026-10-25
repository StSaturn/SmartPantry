import { createContext, useContext } from "react";
import { unavailablePorts, type ExportPorts } from "./ports";

export const ExportPortsContext = createContext<ExportPorts>(unavailablePorts);
export const useExportPorts = () => useContext(ExportPortsContext);

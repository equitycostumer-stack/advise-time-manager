import { useState } from "react";
import AppContext from "./appContextStore";

export function AppProvider({ children }) {

  const [advisor, setAdvisor] = useState("");

  const [status, setStatus] = useState("OFF");

  const [currentTimer, setCurrentTimer] = useState(null);

  const [history, setHistory] = useState([]);

  const value = {

    advisor,
    setAdvisor,

    status,
    setStatus,

    currentTimer,
    setCurrentTimer,

    history,
    setHistory

  };

  return (

    <AppContext.Provider value={value}>
      {children}
    </AppContext.Provider>

  );

}

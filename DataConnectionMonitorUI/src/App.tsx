import { useDisconnectionsData } from "./hooks/useDisconnectionsData";
import { DisconnectionDetails } from "./components/DisconnectionDetails";
import { Route, Routes } from "react-router-dom";
import { Container, Spinner } from "react-bootstrap";
import * as signalR from "@microsoft/signalr";
import { useTheme } from "./contexts/ThemeContext";

import "./App.css";
import { useEffect, useState } from "react";
import { CurrentConnectionStatus, ConnectionStatus } from "./components/CurrentConnectionStatus";
import { LastSuccessfulConnection } from "./components/LastSuccessfulConnection";
import { DisconnectionsList } from "./components/DisconnectionsList";
import { DisconnectionStats } from "./components/DisconnectionStats";
import { Header } from "./components/Header";
import { Footer } from "./components/Footer";

function App() {
  const {
    loading,
    totalDisconnections,
    longestDisconnection,
    groupedDisconnections,
    disconnectionsByDate,
    totalDowntime,
  } = useDisconnectionsData();

  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>(ConnectionStatus.Disconnected);
  const [lastConnection, setLastConnection] = useState<string | null>();
  const [lastConnectionUnavailable, setLastConnectionUnavailable] = useState(false);

  const { theme } = useTheme();

  useEffect(() => {
    const controller = new AbortController();
    let lastConnectionRevision = 0;

    const loadLastConnection = async () => {
      if (controller.signal.aborted) return;
      const revision = ++lastConnectionRevision;

      try {
        const response = await fetch("/api/lastsuccessfulconnection", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`Last successful connection request failed: ${response.status}`);
        }
        const data: { time: string | null } = await response.json();

        // Ignore responses superseded by a newer request or live event.
        if (!controller.signal.aborted && revision === lastConnectionRevision) {
          const time = data.time?.trim() || null;
          setLastConnection(previous => time ?? previous ?? null);
          setLastConnectionUnavailable(false);
        }
      } catch (error) {
        if (!controller.signal.aborted && revision === lastConnectionRevision) {
          console.error("Error fetching last successful connection", error);
          setLastConnectionUnavailable(true);
        }
      }
    };

    const connection = new signalR.HubConnectionBuilder()
      .withUrl("/disconnections-hub",
        {
          skipNegotiation: true,
          transport: signalR.HttpTransportType.WebSockets
        })
      .build();

    connection.on("LastSuccessfulConnection", (lastConnection: string) => {
      const time = lastConnection.trim();
      if (controller.signal.aborted || !time) return;

      lastConnectionRevision++;
      setLastConnection(time);
      setLastConnectionUnavailable(false);
    });

    connection.on("CurrentConnectionStatus", (status: string) => {
      // need to trim() as the status file has a newline character at the end
      if (!controller.signal.aborted) {
        setConnectionStatus(status.trim() as ConnectionStatus);
      }
    });

    // Load the saved timestamp even if the live connection cannot be established.
    void loadLastConnection();

    connection.onclose(() => {
      if (!controller.signal.aborted) {
        setConnectionStatus(ConnectionStatus.Disconnected);
      }
    });

    connection.start()
      .then(() => {
        // Catch any update that happened between the initial request and subscription.
        void loadLastConnection();
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          console.error("error connecting to disconnections hub", err);
        }
      });

    return () => {
      controller.abort();
      void connection.stop().catch(error => {
        console.error("Error stopping disconnections hub", error);
      });
    };
  }, []);

  if (loading) {
    return (
      <div className="d-flex justify-content-center align-items-center"
        style={{ height: "100vh" }}>
        <Spinner animation="border" role="status" variant="primary">
          <span className="visually-hidden">Loading...</span>
        </Spinner>
      </div>
    );
  }

  return (
    <Container fluid data-bs-theme={theme} className="main-container">
      <Header />
      <main>
        <CurrentConnectionStatus connectionStatus={connectionStatus} />
        <LastSuccessfulConnection time={lastConnection} unavailable={lastConnectionUnavailable} />
        <div className="title">Disconnections</div>
        <Routes>
          <Route
            path="/"
            element={<DisconnectionsList disconnections={groupedDisconnections} />}
          />
          <Route
            path="/:date"
            element={<DisconnectionDetails disconnections={disconnectionsByDate} />}
          />
          <Route
            path="/stats"
            element={<DisconnectionStats totalDisconnections={totalDisconnections} totalDowntime={totalDowntime} longestDisconnection={longestDisconnection} />}
          />
        </Routes>
      </main>
      <Footer />
    </Container>
  );
}

export default App;

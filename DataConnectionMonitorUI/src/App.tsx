import { useDisconnectionsData } from "./hooks/useDisconnectionsData";
import { DisconnectionDetails } from "./components/DisconnectionDetails";
import { Route, Routes, useLocation } from "react-router-dom";
import { Alert, Button, Container, Spinner } from "react-bootstrap";
import * as signalR from "@microsoft/signalr";
import { useTheme } from "./contexts/ThemeContext";

import "./App.css";
import { useEffect, useState } from "react";
import { CurrentConnectionStatus, ConnectionStatus, parseConnectionStatus } from "./components/CurrentConnectionStatus";
import { LastSuccessfulConnection } from "./components/LastSuccessfulConnection";
import { DisconnectionsList } from "./components/DisconnectionsList";
import { DisconnectionStats } from "./components/DisconnectionStats";
import { Header } from "./components/Header";
import { Footer } from "./components/Footer";
import { SpeedTests } from "./components/SpeedTests";

function App() {
  const { pathname } = useLocation();
  const {
    loading,
    error,
    retry,
    totalDisconnections,
    longestDisconnection,
    groupedDisconnections,
    disconnectionsByDate,
    totalDowntime,
  } = useDisconnectionsData();

  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>(ConnectionStatus.ApiUnavailable);
  const [lastConnection, setLastConnection] = useState<string | null>();
  const [lastConnectionUnavailable, setLastConnectionUnavailable] = useState(false);

  const { theme } = useTheme();

  useEffect(() => {
    const controller = new AbortController();
    let lastConnectionRevision = 0;
    let statusRevision = 0;
    let restartTimer: ReturnType<typeof setTimeout> | undefined;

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
      .withAutomaticReconnect()
      .build();

    connection.on("LastSuccessfulConnection", (lastConnection: string) => {
      const time = lastConnection.trim();
      if (controller.signal.aborted || !time) return;

      lastConnectionRevision++;
      setLastConnection(time);
      setLastConnectionUnavailable(false);
    });

    connection.on("CurrentConnectionStatus", (status: unknown) => {
      if (controller.signal.aborted || connection.state !== signalR.HubConnectionState.Connected) return;
      const nextStatus = parseConnectionStatus(status);

      // Accept explicit monitor unavailability, but reject malformed messages.
      if (nextStatus !== undefined) {
        statusRevision++;
        setConnectionStatus(nextStatus);
      }
    });

    const markStatusUnavailable = () => {
      if (controller.signal.aborted) return;
      statusRevision++;
      setConnectionStatus(ConnectionStatus.ApiUnavailable);
    };

    const loadCurrentStatus = async () => {
      if (controller.signal.aborted || connection.state !== signalR.HubConnectionState.Connected) return;
      const revision = ++statusRevision;

      try {
        const status = await connection.invoke<unknown>("GetCurrentConnectionStatus");

        // A live event or loss of the hub connection supersedes this snapshot.
        if (!controller.signal.aborted && revision === statusRevision &&
            connection.state === signalR.HubConnectionState.Connected) {
          setConnectionStatus(parseConnectionStatus(status) ?? ConnectionStatus.MonitorUnavailable);
        }
      } catch (error) {
        if (!controller.signal.aborted && revision === statusRevision) {
          console.error("Error fetching current connection status", error);
          markStatusUnavailable();
        }
      }
    };

    const refreshSnapshots = () => {
      void loadCurrentStatus();
      void loadLastConnection();
    };

    const scheduleRestart = () => {
      if (controller.signal.aborted || restartTimer !== undefined) return;
      restartTimer = setTimeout(() => {
        restartTimer = undefined;
        void startConnection();
      }, 5000);
    };

    const startConnection = async () => {
      if (controller.signal.aborted || connection.state !== signalR.HubConnectionState.Disconnected) return;
      try {
        await connection.start();
        if (!controller.signal.aborted) refreshSnapshots();
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error("Error connecting to disconnections hub", error);
          markStatusUnavailable();
          scheduleRestart();
        }
      }
    };

    connection.onreconnecting(markStatusUnavailable);
    connection.onreconnected(refreshSnapshots);
    connection.onclose(() => {
      markStatusUnavailable();
      // Automatic reconnect eventually stops retrying; keep trying while the UI is open.
      scheduleRestart();
    });

    // Load the saved timestamp even if the live connection cannot be established.
    void loadLastConnection();
    void startConnection();

    return () => {
      controller.abort();
      clearTimeout(restartTimer);
      void connection.stop().catch(error => {
        console.error("Error stopping disconnections hub", error);
      });
    };
  }, []);

  return (
    <Container fluid data-bs-theme={theme} className="main-container">
      <Header />
      <main>
        <CurrentConnectionStatus connectionStatus={connectionStatus} />
        <LastSuccessfulConnection time={lastConnection} unavailable={lastConnectionUnavailable} />
        {pathname === "/" && <SpeedTests />}
        <div className="title">Disconnections</div>
        {loading ? (
          <div className="d-flex justify-content-center py-4">
            <Spinner animation="border" role="status" variant="primary">
              <span className="visually-hidden">Loading disconnection history...</span>
            </Spinner>
          </div>
        ) : error ? (
          <Alert variant="warning" className="d-flex align-items-center justify-content-between gap-3">
            Disconnection history is unavailable.
            <Button variant="outline-secondary" size="sm" onClick={retry}>Retry</Button>
          </Alert>
        ) : (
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
        )}
      </main>
      <Footer />
    </Container>
  );
}

export default App;

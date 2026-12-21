import './CurrentConnectionStatus.css';

type CurrentConnectionStatusProps = {
  connectionStatus: ConnectionStatus;
}

export enum ConnectionStatus {
  Connected = "Connected",
  Disconnected = "Disconnected",
  Retrying = "Retrying",
  MonitorUnavailable = "MonitorUnavailable",
  ApiUnavailable = "ApiUnavailable",
}

export const parseConnectionStatus = (value: unknown): ConnectionStatus | undefined => {
  switch (typeof value === "string" ? value.trim() : value) {
    case ConnectionStatus.Connected:
      return ConnectionStatus.Connected;
    case ConnectionStatus.Retrying:
      return ConnectionStatus.Retrying;
    case ConnectionStatus.Disconnected:
      return ConnectionStatus.Disconnected;
    case ConnectionStatus.MonitorUnavailable:
      return ConnectionStatus.MonitorUnavailable;
    default:
      return undefined;
  }
};

const lightClass: Record<ConnectionStatus, string> = {
  [ConnectionStatus.Connected]: 'connection-status-light-connected',
  [ConnectionStatus.Retrying]: 'connection-status-light-retrying',
  [ConnectionStatus.Disconnected]: 'connection-status-light-disconnected',
  [ConnectionStatus.MonitorUnavailable]: 'connection-status-light-unavailable',
  [ConnectionStatus.ApiUnavailable]: 'connection-status-light-unavailable',
};

const statusLabel: Record<ConnectionStatus, string> = {
  [ConnectionStatus.Connected]: 'Connected',
  [ConnectionStatus.Retrying]: 'Retrying',
  [ConnectionStatus.Disconnected]: 'Disconnected',
  [ConnectionStatus.MonitorUnavailable]: 'Monitor unavailable',
  [ConnectionStatus.ApiUnavailable]: 'API unavailable',
};

export const CurrentConnectionStatus = ({ connectionStatus }: CurrentConnectionStatusProps) => {
  return (
    <div className='connection-status'>
      <div className='connection-status-icon' aria-hidden="true">
        <span className={`connection-status-light ${lightClass[connectionStatus]}`} />
      </div>
      <div className='connection-status-text' role="status">
        <strong>Connection Status</strong><br />
        {statusLabel[connectionStatus]}
      </div>
    </div>
  )
}

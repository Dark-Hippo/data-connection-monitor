import './CurrentConnectionStatus.css';

type CurrentConnectionStatusProps = {
  connectionStatus: ConnectionStatus;
}

export enum ConnectionStatus {
  Connected = "Connected",
  Disconnected = "Disconnected",
  Retrying = "Retrying",
  Unavailable = "Unavailable",
}

export const parseConnectionStatus = (value: unknown): ConnectionStatus => {
  switch (typeof value === "string" ? value.trim() : value) {
    case ConnectionStatus.Connected:
      return ConnectionStatus.Connected;
    case ConnectionStatus.Retrying:
      return ConnectionStatus.Retrying;
    case ConnectionStatus.Disconnected:
      return ConnectionStatus.Disconnected;
    default:
      return ConnectionStatus.Unavailable;
  }
};

const lightClass: Record<ConnectionStatus, string> = {
  [ConnectionStatus.Connected]: 'connection-status-light-connected',
  [ConnectionStatus.Retrying]: 'connection-status-light-retrying',
  [ConnectionStatus.Disconnected]: 'connection-status-light-disconnected',
  [ConnectionStatus.Unavailable]: 'connection-status-light-unavailable',
};

export const CurrentConnectionStatus = ({ connectionStatus }: CurrentConnectionStatusProps) => {
  return (
    <div className='connection-status'>
      <div className='connection-status-icon' aria-hidden="true">
        <span className={`connection-status-light ${lightClass[connectionStatus]}`} />
      </div>
      <div className='connection-status-text' role="status">
        <strong>Connection Status</strong><br />
        {connectionStatus}
      </div>
    </div>
  )
}

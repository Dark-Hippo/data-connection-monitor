import { Clock } from 'react-bootstrap-icons';

import './CurrentConnectionStatus.css';

type LastSuccessfulConnectionProps = {
  time?: string | null;
  unavailable?: boolean;
}

export const LastSuccessfulConnection = ({ time, unavailable }: LastSuccessfulConnectionProps) => {
  const displayTime = time ?? (unavailable ? "Unavailable" : time === null ? "Not recorded" : "Loading...");

  return (
    <div className='connection-status'>
      <div className='connection-status-icon'><Clock /></div>
      <div className='connection-status-text'>
        <strong>Last successful test</strong><br />
        {displayTime}
      </div>
    </div>
  )
}

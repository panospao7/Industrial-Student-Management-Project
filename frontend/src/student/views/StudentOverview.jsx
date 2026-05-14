import React from 'react';

export default function StudentOverview({ onStart }) {
  return (
    <div className="animate-fade-in">

      <p className="welcome-text">
        Hey Student! Let's get started on your track selection.
      </p>

      <button className="btn-choose-track" onClick={onStart}>
        Choose track
      </button>

    </div>
  );
}
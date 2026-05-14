
import React from 'react';
import './Loader.css';

const Loader = () => {
    return (
        <div className="loader-container" style={{
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            padding: '2rem',
            minHeight: '200px'
        }}>
            <div className="custom-loader"></div>
        </div>
    );
};

export default Loader;

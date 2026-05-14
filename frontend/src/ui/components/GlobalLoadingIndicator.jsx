import React from 'react';
import { useIsFetching } from '@tanstack/react-query';
import './GlobalLoadingIndicator.css';

const GlobalLoadingIndicator = () => {
    const isFetching = useIsFetching();

    if (!isFetching) return null;

    return <div className="global-loading-bar" />;
};

export default GlobalLoadingIndicator;

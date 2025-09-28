// Collaboration UI component to show connected users and connection status

import { useState } from 'react';
import { Users, Wifi, WifiOff, AlertCircle, RefreshCw } from 'lucide-react';
import type { CollaborationState, UserPresence } from './useCollaboration';

interface CollaborationBarProps {
  collaborationState: CollaborationState;
  currentUserId: string;
  currentUserName: string;
  onReconnect: () => void;
}

export function CollaborationBar({
  collaborationState,
  currentUserId,
  currentUserName,
  onReconnect
}: CollaborationBarProps) {
  const [showUserList, setShowUserList] = useState(false);
  
  const { isConnected, isConnecting, users, error } = collaborationState;
  const connectedUsers = Array.from(users.values());
  const totalUsers = connectedUsers.length + (isConnected ? 1 : 0); // +1 for current user

  const getConnectionStatusIcon = () => {
    if (isConnecting) {
      return <RefreshCw size={16} className="animate-spin text-yellow-500" />;
    }
    if (isConnected) {
      return <Wifi size={16} className="text-green-500" />;
    }
    return <WifiOff size={16} className="text-red-500" />;
  };

  const getConnectionStatusText = () => {
    if (isConnecting) return 'Connecting...';
    if (isConnected) return 'Connected';
    return 'Disconnected';
  };

  const getConnectionStatusColor = () => {
    if (isConnecting) return 'text-yellow-600 bg-yellow-50 border-yellow-200';
    if (isConnected) return 'text-green-600 bg-green-50 border-green-200';
    return 'text-red-600 bg-red-50 border-red-200';
  };

  return (
    <div className="flex items-center space-x-4">
      {/* Connection Status */}
      <div className={`flex items-center space-x-2 px-3 py-1 rounded-md border ${getConnectionStatusColor()}`}>
        {getConnectionStatusIcon()}
        <span className="text-sm font-medium">{getConnectionStatusText()}</span>
        {error && (
          <div className="flex items-center space-x-1">
            <AlertCircle size={14} className="text-red-500" />
            <span className="text-xs text-red-600" title={error}>Error</span>
          </div>
        )}
        {!isConnected && !isConnecting && (
          <button
            onClick={onReconnect}
            className="text-xs px-2 py-1 bg-red-100 hover:bg-red-200 rounded transition-colors"
            title="Reconnect"
          >
            Retry
          </button>
        )}
      </div>

      {/* Active Users */}
      <div className="relative">
        <button
          onClick={() => setShowUserList(!showUserList)}
          className="flex items-center space-x-2 px-3 py-1 rounded-md border border-gray-200 bg-gray-50 hover:bg-gray-100 transition-colors"
          title="Active collaborators"
        >
          <Users size={16} className="text-gray-600" />
          <span className="text-sm font-medium text-gray-700">
            {totalUsers} {totalUsers === 1 ? 'user' : 'users'}
          </span>
        </button>

        {/* User List Dropdown */}
        {showUserList && (
          <div className="absolute top-full mt-2 right-0 w-64 bg-white border border-gray-200 rounded-lg shadow-lg z-50">
            <div className="p-3 border-b border-gray-100">
              <h3 className="text-sm font-semibold text-gray-800">Active Collaborators</h3>
            </div>
            <div className="max-h-48 overflow-y-auto">
              {/* Current User */}
              <div className="p-3 border-b border-gray-50">
                <div className="flex items-center space-x-3">
                  <div className="w-8 h-8 bg-indigo-100 rounded-full flex items-center justify-center">
                    <span className="text-sm font-semibold text-indigo-600">
                      {currentUserName.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <div className="flex-1">
                    <div className="text-sm font-medium text-gray-900">
                      {currentUserName} (You)
                    </div>
                    <div className="flex items-center space-x-1">
                      <div className="w-2 h-2 bg-green-400 rounded-full"></div>
                      <span className="text-xs text-gray-500">Online</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Other Users */}
              {connectedUsers.map((user) => (
                <div key={user.userId} className="p-3 border-b border-gray-50 last:border-b-0">
                  <div className="flex items-center space-x-3">
                    <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
                      <span className="text-sm font-semibold text-blue-600">
                        {user.userName.charAt(0).toUpperCase()}
                      </span>
                    </div>
                    <div className="flex-1">
                      <div className="text-sm font-medium text-gray-900">
                        {user.userName}
                      </div>
                      <div className="flex items-center space-x-1">
                        <div className="w-2 h-2 bg-green-400 rounded-full"></div>
                        <span className="text-xs text-gray-500">
                          {user.selectedTableId ? 'Editing table' : 'Online'}
                        </span>
                      </div>
                    </div>
                  </div>
                  {user.selectedTableId && (
                    <div className="mt-1 ml-11">
                      <span className="text-xs text-indigo-600 bg-indigo-50 px-2 py-1 rounded">
                        Viewing table
                      </span>
                    </div>
                  )}
                </div>
              ))}

              {connectedUsers.length === 0 && isConnected && (
                <div className="p-3 text-center text-gray-500">
                  <p className="text-sm">You're the only one here right now</p>
                  <p className="text-xs mt-1">Share the link to collaborate!</p>
                </div>
              )}

              {!isConnected && (
                <div className="p-3 text-center text-gray-500">
                  <p className="text-sm">Connect to see other collaborators</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Click outside to close dropdown */}
      {showUserList && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setShowUserList(false)}
        />
      )}
    </div>
  );
}
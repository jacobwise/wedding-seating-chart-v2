import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Calendar, Users, Edit, Trash2, FileText } from 'lucide-react';
import { dbUtils, db } from '@/db';
import type { FloorPlan } from '@/db';
import { v4 as uuidv4 } from 'uuid';

interface FloorPlanWithCounts extends FloorPlan {
  guestCount: number;
  tableCount: number;
}

export default function FloorPlansPage() {
  const [floorPlans, setFloorPlans] = useState<FloorPlanWithCounts[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newPlanName, setNewPlanName] = useState('');

  useEffect(() => {
    loadFloorPlans();
  }, []);

  const loadFloorPlans = async () => {
    try {
      setLoading(true);
      const plans = await dbUtils.loadFloorPlans();
      
      // Get counts for each floor plan
      const plansWithCounts = await Promise.all(
        plans.map(async (plan) => {
          const [tableCount, guestCount] = await Promise.all([
            db.tableItems.where('floorPlanId').equals(plan.id).count(),
            db.guests.where('floorPlanId').equals(plan.id).count()
          ]);
          
          return {
            ...plan,
            tableCount,
            guestCount
          };
        })
      );
      
      setFloorPlans(plansWithCounts);
    } catch (error) {
      console.error('Error loading floor plans:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateFloorPlan = async () => {
    if (!newPlanName.trim()) return;

    try {
      const newId = uuidv4();
      await dbUtils.saveFloorPlan(newId, newPlanName.trim(), {}, {});
      setNewPlanName('');
      setShowCreateModal(false);
      loadFloorPlans();
    } catch (error) {
      console.error('Error creating floor plan:', error);
    }
  };

  const handleDeleteFloorPlan = async (id: string) => {
    if (!confirm('Are you sure you want to delete this floor plan?')) return;

    try {
      await dbUtils.deleteFloorPlan(id);
      loadFloorPlans();
    } catch (error) {
      console.error('Error deleting floor plan:', error);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading floor plans...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Wedding Floor Plans</h1>
              <p className="mt-2 text-gray-600">
                Create and manage your wedding seating arrangements
              </p>
            </div>
            <button
              onClick={() => setShowCreateModal(true)}
              className="flex items-center space-x-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
            >
              <Plus size={20} />
              <span>New Floor Plan</span>
            </button>
          </div>
        </div>

        {/* Floor Plans Grid */}
        {floorPlans.length === 0 ? (
          <div className="text-center py-12">
            <FileText size={48} className="mx-auto text-gray-400 mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No floor plans yet</h3>
            <p className="text-gray-600 mb-6">
              Get started by creating your first wedding floor plan
            </p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center space-x-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
            >
              <Plus size={20} />
              <span>Create Floor Plan</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {floorPlans.map((plan) => (
              <div
                key={plan.id}
                className="bg-white rounded-lg shadow-md hover:shadow-lg transition-shadow border border-gray-200"
              >
                <div className="p-6">
                  <div className="flex justify-between items-start mb-4">
                    <h3 className="text-lg font-semibold text-gray-900 truncate">
                      {plan.name}
                    </h3>
                    <div className="flex space-x-2">
                      <button
                        onClick={() => handleDeleteFloorPlan(plan.id)}
                        className="p-1 text-gray-400 hover:text-red-600 transition-colors"
                        title="Delete floor plan"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                  
                  <div className="space-y-2 mb-4">
                    <div className="flex items-center space-x-2 text-sm text-gray-600">
                      <Users size={16} />
                      <span>{plan.guestCount} guests</span>
                    </div>
                    <div className="flex items-center space-x-2 text-sm text-gray-600">
                      <Edit size={16} />
                      <span>{plan.tableCount} tables</span>
                    </div>
                    <div className="flex items-center space-x-2 text-sm text-gray-600">
                      <Calendar size={16} />
                      <span>Updated {plan.updatedAt.toLocaleDateString()}</span>
                    </div>
                  </div>
                  
                  <Link
                    to={`/floor-plan/${plan.id}`}
                    className="block w-full text-center px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
                  >
                    Open Floor Plan
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create Floor Plan Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center">
          <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Create New Floor Plan</h2>
            <div className="space-y-4">
              <div>
                <label htmlFor="planName" className="block text-sm font-medium text-gray-700 mb-2">
                  Floor Plan Name
                </label>
                <input
                  id="planName"
                  type="text"
                  value={newPlanName}
                  onChange={(e) => setNewPlanName(e.target.value)}
                  placeholder="e.g., Reception Layout"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  onKeyPress={(e) => e.key === 'Enter' && handleCreateFloorPlan()}
                />
              </div>
            </div>
            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => {
                  setShowCreateModal(false);
                  setNewPlanName('');
                }}
                className="px-4 py-2 text-gray-700 bg-gray-200 rounded-lg hover:bg-gray-300 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateFloorPlan}
                disabled={!newPlanName.trim()}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Create
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
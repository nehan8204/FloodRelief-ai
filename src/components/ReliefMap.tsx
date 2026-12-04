import { useState } from 'react';
import { AlertOctagon, MapPin, ShieldAlert, Snowflake, Truck } from 'lucide-react';
import type { OperationalPlan } from '../types/relief';

interface ReliefMapProps {
  plan: OperationalPlan | null;
}

type SelectedNode =
  | { kind: 'hub' }
  | { kind: 'camp'; campName: string }
  | { kind: 'barrier'; location: string; restriction: string; sourceMessageId: string }
  | { kind: 'vehicle'; vehicleName: string };

export function ReliefMap({ plan }: ReliefMapProps) {
  const [selected, setSelected] = useState<SelectedNode>({ kind: 'hub' });

  if (!plan || plan.shelter.camps.length === 0) {
    return (
      <div className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-6 flex flex-col justify-between">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#007B70]">
            Operational Topology
          </div>
          <h3 className="text-base font-extrabold text-[#172638] mt-0.5">
            Grounded Sector &amp; Route Map
          </h3>
        </div>

        <div className="my-6 p-6 bg-[#F3F6F9] border border-dashed border-[#172638]/20 rounded-xl text-center space-y-2">
          <MapPin className="w-7 h-7 text-[#172638]/40 mx-auto" />
          <div className="text-sm font-bold text-[#172638]">
            No Grounded Location Topology Available
          </div>
          <p className="text-xs text-[#263B50] max-w-md mx-auto leading-relaxed">
            No relief camp names, road closures, or delivery destinations have been extracted yet.
            Relief Command never invents GPS coordinates or road distances missing from source
            messages.
          </p>
        </div>

        <div className="text-[11px] text-[#263B50] border-t border-[#172638]/10 pt-3">
          Missing geographic fields: camp destinations, road restrictions, and fleet route
          assignments.
        </div>
      </div>
    );
  }

  const camps = plan.shelter.camps;
  const roadRestrictions = plan.transport.roadRestrictions;
  const vehicles = plan.transport.vehicleAllocations;

  const isCampRestricted = (campName: string) =>
    roadRestrictions.some(
      (rr) =>
        campName.toLowerCase().includes(rr.location.toLowerCase()) ||
        rr.location.toLowerCase().includes(campName.toLowerCase()) ||
        Boolean(camps.find((c) => c.campName === campName)?.accessRestriction)
    );

  const svgWidth = 680;
  const svgHeight = Math.max(290, 90 + camps.length * 82);
  const hubPos = { x: 105, y: svgHeight / 2 };

  const campPositions = camps.map((camp, idx) => {
    const step = (svgHeight - 80) / Math.max(1, camps.length);
    const y = 55 + idx * step + step * 0.35;
    const restricted = isCampRestricted(camp.campName);
    const x = restricted ? 555 : 460;
    return { camp, x, y, restricted };
  });

  const restrictedNode = campPositions.find((p) => p.restricted);
  const barrierPos = restrictedNode
    ? { x: 345, y: restrictedNode.y }
    : roadRestrictions.length > 0
      ? { x: 345, y: svgHeight - 55 }
      : null;

  const selectedCamp =
    selected.kind === 'camp'
      ? camps.find((c) => c.campName === selected.campName)
      : null;
  const selectedVehicle =
    selected.kind === 'vehicle'
      ? vehicles.find((v) => v.vehicleName === selected.vehicleName)
      : null;

  return (
    <div className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#007B70]">
            Sector Topology
          </div>
          <h3 className="text-base font-extrabold text-[#172638] mt-0.5">
            Operational Sector &amp; Route Topology
          </h3>
          <p className="text-xs text-[#263B50] mt-0.5">
            Logical network derived strictly from extracted messages (no fabricated GPS coordinates
            or distances). Click any node to inspect details.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#263B50] font-medium">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#263B50]" />
            <span>Open Route</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#FF9B45]" />
            <span>4x4 Pickup Only</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#00AFA0]" />
            <span>Cold-Chain Van</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#E65353]" />
            <span>Closed Road</span>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-stretch">
        {/* Interactive SVG Network */}
        <div className="xl:col-span-2 bg-[#F3F6F9] border border-[#172638]/12 rounded-xl p-3 overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full h-auto min-w-[540px]"
            role="img"
            aria-label="Operational supply distribution topology schematic"
          >
            <defs>
              <pattern id="rc-grid" width="32" height="32" patternUnits="userSpaceOnUse">
                <path
                  d="M 32 0 L 0 0 0 32"
                  fill="none"
                  stroke="rgba(23, 38, 56, 0.06)"
                  strokeWidth="1"
                />
              </pattern>
            </defs>
            <rect width={svgWidth} height={svgHeight} fill="url(#rc-grid)" />

            {/* Routes from Staging Hub to Camps */}
            {campPositions.map(({ camp, x, y, restricted }) => {
              if (restricted && barrierPos) {
                return (
                  <g key={`route-${camp.campName}`}>
                    <line
                      x1={hubPos.x + 36}
                      y1={hubPos.y}
                      x2={barrierPos.x - 16}
                      y2={barrierPos.y}
                      stroke="#E65353"
                      strokeWidth="2"
                      strokeDasharray="6 5"
                    />
                    <path
                      d={`M ${hubPos.x + 30} ${hubPos.y + 14} Q ${(hubPos.x + x) / 2} ${
                        y + 55
                      }, ${x - 28} ${y + 6}`}
                      fill="none"
                      stroke="#FF9B45"
                      strokeWidth="2.5"
                    />
                  </g>
                );
              }
              return (
                <g key={`route-${camp.campName}`}>
                  <line
                    x1={hubPos.x + 36}
                    y1={hubPos.y}
                    x2={x - 28}
                    y2={y}
                    stroke="#263B50"
                    strokeWidth="2.5"
                    strokeOpacity="0.9"
                  />
                  {plan.transport.coldChainCompliant && (
                    <line
                      x1={hubPos.x + 36}
                      y1={hubPos.y + 7}
                      x2={x - 28}
                      y2={y + 7}
                      stroke="#00AFA0"
                      strokeWidth="1.75"
                      strokeDasharray="4 4"
                    />
                  )}
                </g>
              );
            })}

            {/* Staging Hub Node */}
            <g onClick={() => setSelected({ kind: 'hub' })} className="cursor-pointer">
              <rect
                x={hubPos.x - 42}
                y={hubPos.y - 28}
                width="84"
                height="56"
                rx="10"
                fill="#172638"
                stroke={selected.kind === 'hub' ? '#00AFA0' : '#172638'}
                strokeWidth="2"
              />
              <text
                x={hubPos.x}
                y={hubPos.y - 4}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="10"
                fontWeight="700"
              >
                STAGING HUB
              </text>
              <text
                x={hubPos.x}
                y={hubPos.y + 12}
                textAnchor="middle"
                fill="#00AFA0"
                fontSize="11"
                fontWeight="600"
              >
                {vehicles.length} Fleet Types
              </text>
            </g>

            {/* Road Barrier Node */}
            {barrierPos && roadRestrictions[0] && (
              <g
                onClick={() =>
                  setSelected({
                    kind: 'barrier',
                    location: roadRestrictions[0].location,
                    restriction: roadRestrictions[0].restriction,
                    sourceMessageId: roadRestrictions[0].sourceMessageId,
                  })
                }
                className="cursor-pointer"
              >
                <polygon
                  points={`${barrierPos.x},${barrierPos.y - 16} ${barrierPos.x + 16},${barrierPos.y} ${barrierPos.x},${barrierPos.y + 16} ${barrierPos.x - 16},${barrierPos.y}`}
                  fill="#FDECEC"
                  stroke="#E65353"
                  strokeWidth="2"
                />
                <text
                  x={barrierPos.x}
                  y={barrierPos.y + 4}
                  textAnchor="middle"
                  fill="#B42828"
                  fontSize="12"
                  fontWeight="800"
                >
                  !
                </text>
                <text
                  x={barrierPos.x}
                  y={barrierPos.y - 22}
                  textAnchor="middle"
                  fill="#B42828"
                  fontSize="10"
                  fontWeight="700"
                >
                  Trucks Blocked
                </text>
              </g>
            )}

            {/* Relief Camp Nodes */}
            {campPositions.map(({ camp, x, y, restricted }) => {
              const isSelected =
                selected.kind === 'camp' && selected.campName === camp.campName;
              const fillColor = restricted ? '#FFF3E6' : '#FFFFFF';
              const strokeColor = isSelected ? '#172638' : restricted ? '#FF9B45' : '#239B75';
              const subColor = restricted ? '#9A4A05' : '#17684E';
              return (
                <g
                  key={camp.campName}
                  onClick={() => setSelected({ kind: 'camp', campName: camp.campName })}
                  className="cursor-pointer"
                >
                  <rect
                    x={x - 26}
                    y={y - 24}
                    width="138"
                    height="48"
                    rx="10"
                    fill={fillColor}
                    stroke={strokeColor}
                    strokeWidth={isSelected ? '2.5' : '1.5'}
                  />
                  <text
                    x={x + 43}
                    y={y - 4}
                    textAnchor="middle"
                    fill="#172638"
                    fontSize="11"
                    fontWeight="700"
                  >
                    {camp.campName.length > 18
                      ? `${camp.campName.slice(0, 17)}…`
                      : camp.campName}
                  </text>
                  <text
                    x={x + 43}
                    y={y + 12}
                    textAnchor="middle"
                    fill={subColor}
                    fontSize="10"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {camp.allocatedPeople}/{camp.capacity} ppl
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Grounded Inspector Panel */}
        <div className="bg-[#F3F6F9] border border-[#172638]/12 rounded-xl p-4 flex flex-col justify-between space-y-4">
          {selected.kind === 'hub' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[#172638]">
                <Truck className="w-4 h-4 text-[#007B70]" />
                <span>Staging &amp; Fleet Dispatch Hub</span>
              </div>
              <p className="text-xs text-[#263B50] leading-relaxed">
                Dispatches {plan.transport.totalFoodCargoKg.toLocaleString()} kg of{' '}
                {plan.operationDays}-day food rations plus cold-chain medical supplies across{' '}
                {plan.transport.totalTrips} planned trips.
              </p>
              <div className="space-y-1.5">
                {vehicles.map((v, i) => (
                  <button
                    key={i}
                    onClick={() => setSelected({ kind: 'vehicle', vehicleName: v.vehicleName })}
                    className="w-full text-left px-3 py-2 rounded-lg bg-[#FFFFFF] hover:bg-[#E7EEF5] border border-[#172638]/12 text-xs flex items-center justify-between transition-colors"
                  >
                    <span className="font-semibold text-[#172638] flex items-center gap-1.5">
                      {v.capabilities.includes('cold_box') && (
                        <Snowflake className="w-3.5 h-3.5 text-[#00AFA0]" />
                      )}
                      {v.vehicleName}
                    </span>
                    <span className="font-mono font-bold text-[#007B70] tabular-nums">
                      {v.assignedTrips} trip · {v.assignedCargoKg} kg
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {selected.kind === 'camp' && selectedCamp && (
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center gap-2 font-bold text-[#17684E]">
                <MapPin className="w-4 h-4" />
                <span>{selectedCamp.campName}</span>
              </div>
              <div className="space-y-1.5 pt-1 text-[#172638] font-mono tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[#263B50] font-sans">Occupancy</span>
                  <span>
                    {selectedCamp.allocatedPeople} / {selectedCamp.capacity} (
                    {selectedCamp.utilizationPct}%)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#263B50] font-sans">Women &amp; Children</span>
                  <span className="text-[#239B75] font-bold">
                    {selectedCamp.womenAndChildrenCount} (Separate)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#263B50] font-sans">General Section</span>
                  <span>{selectedCamp.generalPopulationCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#263B50] font-sans">Source</span>
                  <span>{selectedCamp.sourceMessageId}</span>
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#FFFFFF] border border-[#172638]/12 text-[#263B50]">
                <span className="font-bold text-[#172638]">Access: </span>
                {selectedCamp.accessRestriction || 'Accessible to all fleet vehicles'}
              </div>
            </div>
          )}

          {selected.kind === 'barrier' && (
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center gap-2 font-bold text-[#B42828]">
                <AlertOctagon className="w-4 h-4" />
                <span>Road Restriction: {selected.location}</span>
              </div>
              <p className="text-[#172638] leading-relaxed">{selected.restriction}</p>
              <div className="font-mono text-[#263B50]">Source: {selected.sourceMessageId}</div>
            </div>
          )}

          {selected.kind === 'vehicle' && selectedVehicle && (
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center gap-2 font-bold text-[#007B70]">
                <Truck className="w-4 h-4" />
                <span>{selectedVehicle.vehicleName}</span>
              </div>
              <div className="space-y-1 font-mono tabular-nums text-[#172638]">
                <div className="flex justify-between">
                  <span className="font-sans text-[#263B50]">Trips Assigned</span>
                  <span>{selectedVehicle.assignedTrips}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-[#263B50]">Cargo / Capacity</span>
                  <span>
                    {selectedVehicle.assignedCargoKg} / {selectedVehicle.capacityKgPerTrip} kg/trip
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-[#263B50]">Destinations</span>
                  <span className="font-sans text-right">
                    {selectedVehicle.assignedCamps.join(', ')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-[#263B50]">Total Cost</span>
                  <span className="font-bold">Rs {selectedVehicle.totalCost.toLocaleString()}</span>
                </div>
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-[#172638]/10 text-[11px] text-[#263B50] flex items-start gap-2">
            <ShieldAlert className="w-3.5 h-3.5 text-[#C86414] shrink-0 mt-0.5" />
            <span>
              Not grounded in messages: GPS coordinates, exact km distances, and terrain elevation.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

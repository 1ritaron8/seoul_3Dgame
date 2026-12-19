// Runtime connections for a bundled district. These are in-game paths only.
// Intermediate turns belong to the graph, not the destination menu.
export function districtNetwork(data,home) {
  if(!home || !data?.walkNetwork)return null;
  const {stops,edges}=data.walkNetwork;
  const names=new Map(stops.map(s=>[s.id,s.name]));
  const graph=new Map();
  function link(from,to,points){
    if(!graph.has(from))graph.set(from,[]);
    graph.get(from).push({to,points});
  }
  for(const {from,to,points} of edges){
    link(from,to,points);
    link(to,from,[...points].reverse());
  }
  function plan(from,to){
    if(from===to||!names.has(from)||!names.has(to))return null;
    const paths=new Map([[from,[]]]);
    for(const [id,path] of paths){
      if(id===to){
        const name=names.get(id);
        const length=path.slice(1).reduce((m,[x,,z],i)=>m+Math.hypot(x-path[i][0],z-path[i][2]),0);
        return {points:path,name,arrival:name+' 도착',length,from,to,posts:[]};
      }
      for(const edge of graph.get(id)??[]){
        if(!paths.has(edge.to))paths.set(edge.to,path.concat(path.length?edge.points.slice(1):edge.points));
      }
    }
    return null;
  }
  return {stops,edges,plan};
}

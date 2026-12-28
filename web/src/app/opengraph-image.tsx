import { ImageResponse } from 'next/og';
export const alt='PRICENEST — Product price discovery';
export const size={width:1200,height:630};export const contentType='image/png';
export default function Image(){return new ImageResponse(<div style={{width:'100%',height:'100%',display:'flex',flexDirection:'column',justifyContent:'center',padding:90,background:'#f1efe7',color:'#493b24'}}><div style={{fontSize:24,letterSpacing:5}}>PRICENEST</div><div style={{fontSize:68,fontWeight:700,marginTop:42}}>Better price discovery.\nClear comparisons.</div><div style={{fontSize:24,marginTop:40}}>A focused workspace for informed work.</div></div>,size);}

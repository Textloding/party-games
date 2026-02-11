import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'

function Home() {
  const navigate = useNavigate()
  const [currentRule, setCurrentRule] = useState(0)
  const [demoPhase, setDemoPhase] = useState('run') // run, stop, hide, move, eliminate
  const [eliminatedPlayer, setEliminatedPlayer] = useState(null)
  const [difficulty, setDifficulty] = useState('easy')
  const [duration, setDuration] = useState(60)
  const [playerCount, setPlayerCount] = useState(1) // 每人操纵的玩家数量
  const [lives, setLives] = useState(1) // 每人生命数
  
  // 游戏规则列表
  const gameRules = [
    {
      title: '🎮 基本规则',
      desc: '娃娃背对你时，拼命向前跑！娃娃转过头时，立刻停下！被发现移动就会被淘汰。',
      animation: 'basic'
    },
    {
      title: '👥 躲藏功能',
      desc: '躲在其他玩家身后可以避免被检测！利用前方玩家作为掩护，即使移动也不会被发现。',
      animation: 'hide'
    },
    {
      title: '↔️ 左右移动',
      desc: '除了前进，还可以左右移动调整位置，寻找更好的躲藏点或超越其他玩家。',
      animation: 'move'
    },
    {
      title: '📱 简单模式',
      desc: '点击屏幕前进，松开停止。适合新手玩家，操作简单直观。',
      animation: 'easy'
    },
    {
      title: '📲 中等模式',
      desc: '摇晃手机前进，停止摇晃则停止。需要稳定的手部控制，更有挑战性。',
      animation: 'medium'
    },
    {
      title: '🎯 困难模式',
      desc: '陀螺仪检测抖动，任何微小抖动都会被检测。需要极度稳定，高手专属！',
      animation: 'hard'
    }
  ]
  
  
  // 根据当前规则切换对应的动画
  useEffect(() => {
    // 每个规则对应的动画序列
    const ruleAnimations = {
      0: ['run', 'run', 'stop', 'eliminate'], // 基本规则：跑、停、淘汰
      1: ['run', 'run', 'hide1', 'hide2', 'hide3'], // 躲藏：跑→停止→B从后面追上A
      2: ['moveLeft', 'moveLeft', 'moveRight', 'moveRight'], // 左右移动
      3: ['run', 'run', 'run', 'stop', 'stop', 'stop'], // 简单模式：点击前进
      4: ['run', 'run', 'run', 'stop', 'stop', 'stop'], // 中等模式：摇晃前进
      5: ['run', 'run', 'run', 'stop', 'stop', 'stop']  // 困难模式：陀螺仪检测
    }
    
    const phases = ruleAnimations[currentRule] || ruleAnimations[0]
    let index = 0
    
    // 立即设置初始状态
    setDemoPhase(phases[0])
    setEliminatedPlayer(null)
    
    const timer = setInterval(() => {
      index = (index + 1) % phases.length
      const phase = phases[index]
      setDemoPhase(phase)
      
      // 淘汰演示（仅基本规则）
      if (phase === 'eliminate' && currentRule === 0) {
        setEliminatedPlayer('C')
        const audio = new Audio('/gun.mp3')
        audio.volume = 0.3
        audio.play().catch(() => {})
      } else {
        setEliminatedPlayer(null)
      }
    }, 1200)
    
    return () => clearInterval(timer)
  }, [currentRule])

  const difficulties = [
    { 
      id: 'easy', 
      name: '简单', 
      desc: '点击屏幕前进',
      color: 'from-green-500 to-green-600',
      icon: '👆'
    },
    { 
      id: 'medium', 
      name: '中等', 
      desc: '摇晃手机前进',
      color: 'from-yellow-500 to-orange-500',
      icon: '📱'
    },
    { 
      id: 'hard', 
      name: '困难', 
      desc: '陀螺仪检测抖动',
      color: 'from-red-500 to-red-600',
      icon: '🎯'
    }
  ]

  const handleStartGame = () => {
    navigate('/squid-game/play', { 
      state: { difficulty, duration, virtualPlayerCount: playerCount, lives } 
    })
  }

  return (
    <div className="min-h-screen flex flex-col p-4 relative overflow-hidden">
      {/* 背景装饰 */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-20 left-10 w-32 h-32 bg-squid-pink/20 rounded-full blur-3xl" />
        <div className="absolute bottom-20 right-10 w-48 h-48 bg-pink-500/20 rounded-full blur-3xl" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-squid-pink/10 rounded-full blur-3xl" />
      </div>

      {/* 返回按钮 */}
      <motion.button
        className="self-start mb-4 text-white/60 hover:text-white flex items-center gap-2 transition-colors z-20"
        onClick={() => navigate('/')}
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
      >
        ← 返回游戏选择
      </motion.button>

      {/* 主内容 */}
      <motion.div 
        className="card-squid max-w-4xl w-full z-10 mx-auto"
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
      >
        {/* 标题 */}
        <motion.h1 
          className="text-5xl md:text-7xl font-black text-center mb-2 bg-gradient-to-r from-squid-pink via-pink-400 to-squid-pink bg-clip-text text-transparent"
          initial={{ scale: 0.8 }}
          animate={{ scale: 1 }}
          transition={{ duration: 0.5, delay: 0.2 }}
        >
          🦑 鱿鱼游戏
        </motion.h1>
        <motion.h2 
          className="text-3xl md:text-4xl font-bold text-center text-white/90 mb-8"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
        >
          123木头人
        </motion.h2>

        {/* 游戏规则动态展示 */}
        <motion.div 
          className="mb-8"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
        >
          <div className="relative aspect-video bg-gradient-to-b from-indigo-900/50 to-black/50 rounded-xl overflow-hidden border-2 border-white/20">
            {/* 规则介绍 - 顶部 */}
            <div className="absolute top-0 left-0 right-0 z-20 bg-black/80 backdrop-blur-sm py-2 px-4">
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentRule}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.3 }}
                  className="text-center"
                >
                  <span className="text-squid-pink font-bold">{gameRules[currentRule].title}</span>
                  <span className="text-white/80 text-sm ml-2">{gameRules[currentRule].desc}</span>
                </motion.div>
              </AnimatePresence>
            </div>
            
            {/* 主内容区域 - 规则3-6时分割为80%游戏+20%手机 */}
            <div className="absolute top-[12%] bottom-[15%] left-0 right-0 flex">
              {/* 游戏场景区域 */}
              <div className={`relative ${currentRule >= 2 ? 'w-[80%]' : 'w-full'}`}>
                {/* 天空 */}
                <div className="absolute top-0 left-0 right-0 h-[35%] bg-gradient-to-b from-indigo-800 to-orange-300/30" />
                
                {/* 终点线 */}
                <div className="absolute top-[30%] left-0 right-0 h-2 bg-gradient-to-r from-red-500 via-white to-red-500" />
                
                {/* 娃娃 */}
                <motion.div 
                  className="absolute top-[20%] left-1/2 -translate-x-1/2 z-10"
                  animate={{ rotateY: (demoPhase === 'stop' || demoPhase === 'eliminate' || demoPhase === 'hideStop') ? 0 : 180 }}
                  transition={{ duration: 0.3 }}
                >
                  <div className="relative" style={{ transform: 'scale(0.35)' }}>
                    <div className="w-12 h-12 bg-gradient-to-b from-amber-100 to-amber-200 rounded-full border-2 border-amber-300 relative">
                      {(demoPhase === 'stop' || demoPhase === 'eliminate' || demoPhase === 'hideStop') && (
                        <>
                          <div className="absolute top-3 left-2 w-2 h-2 bg-gray-900 rounded-full" />
                          <div className="absolute top-3 right-2 w-2 h-2 bg-gray-900 rounded-full" />
                        </>
                      )}
                    </div>
                    <div className="w-10 h-14 bg-orange-500 rounded-b-xl mx-auto -mt-1" />
                  </div>
                </motion.div>
                
                {/* 状态指示 - 左上角 */}
                <div className="absolute top-2 left-2 z-20">
                  <div 
                    className={`px-3 py-1 rounded-lg font-bold text-sm shadow-lg ${
                      (demoPhase === 'stop' || demoPhase === 'eliminate' || demoPhase.startsWith('hide'))
                        ? 'bg-red-600 text-white' 
                        : 'bg-green-600 text-white'
                    }`}
                  >
                    {(demoPhase === 'stop' || demoPhase === 'eliminate' || demoPhase.startsWith('hide')) ? '停！' : '跑！'}
                  </div>
                </div>
                
                {/* 规则0: 基本规则 - A跑、停、被淘汰 */}
                {currentRule === 0 && (
                  <div className="absolute bottom-[10%] left-1/2 -translate-x-1/2">
                    <motion.div
                      className="relative"
                      animate={{ 
                        y: demoPhase === 'run' ? -10 : 0,
                        scale: eliminatedPlayer === 'C' ? 0 : 1
                      }}
                      transition={{ duration: 0.8, ease: 'easeOut' }}
                    >
                      {eliminatedPlayer === 'C' ? (
                        <div className="text-center">
                          <div className="text-3xl">💥</div>
                          <div className="text-red-400 text-sm font-bold mt-1">淘汰!</div>
                        </div>
                      ) : (
                        <>
                          <div className="w-6 h-6 bg-green-500 rounded-full border-2 border-white shadow-lg mx-auto"
                               style={{ boxShadow: '0 0 10px #22c55e' }} />
                          <div className="text-[10px] text-white bg-black/70 px-2 py-0.5 rounded mt-1 text-center">A</div>
                        </>
                      )}
                    </motion.div>
                  </div>
                )}
                
                {/* 规则1: 躲藏功能 - 跑时B在A后面，停止时B追上A */}
                {currentRule === 1 && (
                  <div className="absolute bottom-[5%] left-1/2 -translate-x-1/2" style={{ height: '50%', width: '80px' }}>
                    {/* A在前面 - 停止时保持在前进位置不动 */}
                    <div
                      className="absolute left-1/2 -translate-x-1/2"
                      style={{ top: '0%' }}
                    >
                      <div className="w-6 h-6 bg-green-500 rounded-full border-2 border-white shadow-lg"
                           style={{ boxShadow: '0 0 10px #22c55e' }} />
                      <div className="text-[10px] text-white bg-black/70 px-2 py-0.5 rounded mt-1 text-center">A</div>
                      {demoPhase.startsWith('hide') && (
                        <div className="absolute -top-5 left-1/2 -translate-x-1/2 text-[9px] text-red-400 bg-black/60 px-1 rounded whitespace-nowrap">停止</div>
                      )}
                    </div>
                    {/* B在后面 - 跑时在A后面，停止时追上A */}
                    <motion.div
                      className="absolute"
                      style={{ left: 'calc(50% + 3px)' }}
                      animate={{ 
                        top: demoPhase === 'run' ? '70%' : 
                             demoPhase === 'hide1' ? '45%' : 
                             demoPhase === 'hide2' ? '20%' : 
                             demoPhase === 'hide3' ? '0%' : '70%'
                      }}
                      transition={{ duration: 0.8 }}
                    >
                      <div className="w-6 h-6 bg-blue-500 rounded-full border-2 border-white shadow-lg"
                           style={{ boxShadow: '0 0 10px #3b82f6' }} />
                      <div className="text-[10px] text-white bg-black/70 px-2 py-0.5 rounded mt-1 text-center">B</div>
                      {demoPhase.startsWith('hide') && (
                        <div className="absolute -top-5 left-1/2 -translate-x-1/2 text-[9px] text-green-400 bg-black/60 px-1 rounded whitespace-nowrap">躲藏可跑</div>
                      )}
                    </motion.div>
                  </div>
                )}
                
                {/* 规则2: 左右移动 - A左右移动 */}
                {currentRule === 2 && (
                  <div className="absolute bottom-[10%] left-1/2 -translate-x-1/2">
                    <motion.div
                      className="relative"
                      animate={{ x: demoPhase === 'moveLeft' ? -30 : (demoPhase === 'moveRight' ? 30 : 0) }}
                      transition={{ duration: 0.8, ease: 'easeOut' }}
                    >
                      <div className="w-6 h-6 bg-green-500 rounded-full border-2 border-white shadow-lg mx-auto"
                           style={{ boxShadow: '0 0 10px #22c55e' }} />
                      <div className="text-[10px] text-white bg-black/70 px-2 py-0.5 rounded mt-1 text-center">A</div>
                    </motion.div>
                  </div>
                )}
                
                {/* 规则3-5: A前进，跑时有动画，停止时保持位置 */}
                {currentRule >= 3 && (
                  <div className="absolute bottom-[5%] left-1/2 -translate-x-1/2" style={{ height: '50%' }}>
                    <motion.div
                      className="absolute left-1/2 -translate-x-1/2"
                      animate={{ 
                        top: demoPhase === 'run' ? ['30%', '0%'] : '0%',
                        scale: demoPhase === 'run' ? [1, 1.05, 1] : 1
                      }}
                      transition={{ 
                        duration: demoPhase === 'run' ? 1 : 0,
                        repeat: demoPhase === 'run' ? Infinity : 0
                      }}
                    >
                      <div className="w-6 h-6 bg-green-500 rounded-full border-2 border-white shadow-lg mx-auto"
                           style={{ boxShadow: demoPhase === 'run' ? '0 0 15px #22c55e' : '0 0 10px #22c55e' }} />
                      <div className="text-[10px] text-white bg-black/70 px-2 py-0.5 rounded mt-1 text-center">A</div>
                    </motion.div>
                  </div>
                )}
              </div>
              
              {/* 手机端演示区域 - 规则2-5显示，尽可能大 */}
              {currentRule >= 2 && (
                <div className="w-[35%] bg-black/60 border-l border-white/20 flex flex-col items-center justify-center p-3">
                  <div className="text-xs text-white/70 mb-2 font-medium">手机端操作</div>
                  
                  {/* 手机框 - 更大边框 */}
                  <div className="w-32 h-56 bg-gray-800 rounded-3xl border-4 border-gray-400 relative overflow-hidden shadow-2xl">
                    {/* 状态栏 */}
                    <div className={`h-6 flex items-center justify-center text-[10px] font-bold ${
                      demoPhase === 'stop' ? 'bg-red-600 text-white' : 'bg-green-600 text-white'
                    }`}>
                      {demoPhase === 'stop' ? '停！不要动！' : '快跑！'}
                    </div>
                    
                    {/* 规则2: 方向选择+点击区域 */}
                    {currentRule === 2 && (
                      <div className="h-[calc(100%-1.5rem)] flex flex-col bg-gray-900">
                        {/* 方向按钮 */}
                        <div className="flex justify-center gap-2 py-3 bg-black/50">
                          <motion.div 
                            className={`px-3 py-2 rounded-lg text-sm font-bold ${
                              demoPhase === 'moveLeft' ? 'bg-squid-pink text-white' : 'bg-white/20 text-white/60'
                            }`}
                            animate={{ scale: demoPhase === 'moveLeft' ? 1.15 : 1 }}
                          >← 左</motion.div>
                          <div className="px-3 py-2 rounded-lg bg-squid-pink/50 text-sm text-white">↑ 前</div>
                          <motion.div 
                            className={`px-3 py-2 rounded-lg text-sm font-bold ${
                              demoPhase === 'moveRight' ? 'bg-squid-pink text-white' : 'bg-white/20 text-white/60'
                            }`}
                            animate={{ scale: demoPhase === 'moveRight' ? 1.15 : 1 }}
                          >右 →</motion.div>
                        </div>
                        {/* 点击区域 - 有点击动画 */}
                        <motion.div 
                          className={`flex-1 flex items-center justify-center ${
                            (demoPhase === 'moveLeft' || demoPhase === 'moveRight') ? 'bg-squid-pink/30' : 'bg-gray-800'
                          }`}
                          animate={{ scale: (demoPhase === 'moveLeft' || demoPhase === 'moveRight') ? [1, 0.97, 1] : 1 }}
                          transition={{ repeat: (demoPhase === 'moveLeft' || demoPhase === 'moveRight') ? Infinity : 0, duration: 0.3 }}
                        >
                          <div className="text-center">
                            <motion.div 
                              className="text-4xl"
                              animate={{ scale: (demoPhase === 'moveLeft' || demoPhase === 'moveRight') ? [1, 1.3, 1] : 1 }}
                              transition={{ repeat: (demoPhase === 'moveLeft' || demoPhase === 'moveRight') ? Infinity : 0, duration: 0.3 }}
                            >👆</motion.div>
                            <div className="text-sm text-white font-medium mt-2">
                              {(demoPhase === 'moveLeft' || demoPhase === 'moveRight') ? '点击中...' : '点击移动'}
                            </div>
                          </div>
                        </motion.div>
                      </div>
                    )}
                    
                    {/* 规则3: 上方选方向+点击屏幕 */}
                    {currentRule === 3 && (
                      <div className="h-[calc(100%-1.5rem)] flex flex-col bg-gray-900">
                        {/* 方向选择 */}
                        <div className="flex justify-center gap-2 py-3 bg-black/50">
                          <div className="px-3 py-2 rounded-lg bg-white/20 text-sm text-white/60">←</div>
                          <div className="px-3 py-2 rounded-lg bg-squid-pink text-sm text-white font-bold">↑ 前进</div>
                          <div className="px-3 py-2 rounded-lg bg-white/20 text-sm text-white/60">→</div>
                        </div>
                        {/* 点击区域 */}
                        <motion.div 
                          className={`flex-1 flex items-center justify-center ${
                            demoPhase === 'run' ? 'bg-squid-pink/30' : 'bg-gray-800'
                          }`}
                          animate={{ scale: demoPhase === 'run' ? [1, 0.97, 1] : 1 }}
                          transition={{ repeat: demoPhase === 'run' ? Infinity : 0, duration: 0.3 }}
                        >
                          <div className="text-center">
                            <motion.div 
                              className="text-5xl"
                              animate={{ scale: demoPhase === 'run' ? [1, 1.3, 1] : 1 }}
                              transition={{ repeat: demoPhase === 'run' ? Infinity : 0, duration: 0.3 }}
                            >👆</motion.div>
                            <div className="text-sm text-white font-medium mt-2">
                              {demoPhase === 'run' ? '点击中...' : '点击前进'}
                            </div>
                          </div>
                        </motion.div>
                      </div>
                    )}
                    
                    {/* 规则4: 摇晃手机 */}
                    {currentRule === 4 && (
                      <div className={`h-[calc(100%-1.5rem)] flex items-center justify-center ${
                        demoPhase === 'run' ? 'bg-gradient-to-b from-squid-pink/20 to-gray-900' : 'bg-gray-900'
                      }`}>
                        <div className="text-center">
                          <motion.div
                            className="text-6xl"
                            animate={{ 
                              rotate: demoPhase === 'run' ? [-25, 25, -25] : 0,
                              scale: demoPhase === 'run' ? 1.1 : 1
                            }}
                            transition={{ repeat: demoPhase === 'run' ? Infinity : 0, duration: 0.12 }}
                          >
                            📱
                          </motion.div>
                          <div className="text-base text-white font-bold mt-3">
                            {demoPhase === 'run' ? '摇晃中...' : '保持静止'}
                          </div>
                          {demoPhase === 'run' && (
                            <div className="text-sm text-squid-pink mt-2 animate-pulse font-medium">移动中</div>
                          )}
                        </div>
                      </div>
                    )}
                    
                    {/* 规则5: 陀螺仪 */}
                    {currentRule === 5 && (
                      <div className={`h-[calc(100%-1.5rem)] flex items-center justify-center ${
                        demoPhase === 'run' ? 'bg-gradient-to-b from-squid-pink/20 to-gray-900' : 'bg-gray-900'
                      }`}>
                        <div className="text-center">
                          <motion.div
                            className="text-6xl"
                            animate={{ rotate: demoPhase === 'run' ? [0, 8, -8, 0] : 0 }}
                            transition={{ repeat: demoPhase === 'run' ? Infinity : 0, duration: 0.25 }}
                          >
                            🛡️
                          </motion.div>
                          <div className="text-base text-white font-bold mt-3">
                            {demoPhase === 'run' ? '轻微抖动' : '绝对静止!'}
                          </div>
                          <div className="text-xs text-white/60 mt-1">
                            {demoPhase === 'run' ? '前进中' : '任何抖动都会被检测'}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
            
            {/* 底部导航 */}
            <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-3">
              
              {/* 规则导航按钮 */}
              <div className="flex justify-center items-center gap-4 mt-3">
                <button
                  className="w-8 h-8 bg-white/20 hover:bg-white/30 rounded-full flex items-center justify-center text-white transition-all disabled:opacity-30"
                  onClick={() => setCurrentRule(prev => Math.max(0, prev - 1))}
                  disabled={currentRule === 0}
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                
                <div className="flex gap-2">
                  {gameRules.map((_, i) => (
                    <button
                      key={i}
                      className={`w-2 h-2 rounded-full transition-all ${
                        i === currentRule ? 'bg-squid-pink w-6' : 'bg-white/30 hover:bg-white/50'
                      }`}
                      onClick={() => setCurrentRule(i)}
                    />
                  ))}
                </div>
                
                <button
                  className="w-8 h-8 bg-white/20 hover:bg-white/30 rounded-full flex items-center justify-center text-white transition-all disabled:opacity-30"
                  onClick={() => setCurrentRule(prev => Math.min(gameRules.length - 1, prev + 1))}
                  disabled={currentRule === gameRules.length - 1}
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              </div>
              
              <p className="text-white/40 text-xs text-center mt-2">{currentRule + 1} / {gameRules.length}</p>
            </div>
          </div>
          <p className="text-white/50 text-sm text-center mt-2">
            点击左右箭头查看所有规则
          </p>
        </motion.div>

        {/* 难度选择 */}
        <motion.div 
          className="mb-8"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6 }}
        >
          <h3 className="text-xl font-bold text-white mb-4 text-center">选择难度</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {difficulties.map((diff) => (
              <motion.button
                key={diff.id}
                className={`p-4 rounded-xl border-2 transition-all ${
                  difficulty === diff.id 
                    ? 'border-squid-pink bg-squid-pink/20 scale-105' 
                    : 'border-white/20 bg-white/5 hover:bg-white/10'
                }`}
                onClick={() => setDifficulty(diff.id)}
                whileHover={{ scale: difficulty === diff.id ? 1.05 : 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                <div className="text-4xl mb-2">{diff.icon}</div>
                <div className={`text-xl font-bold bg-gradient-to-r ${diff.color} bg-clip-text text-transparent`}>
                  {diff.name}
                </div>
                <div className="text-white/60 text-sm mt-1">{diff.desc}</div>
              </motion.button>
            ))}
          </div>
        </motion.div>

        {/* 每人操纵玩家数量 */}
        <motion.div 
          className="mb-6"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.65 }}
        >
          <h3 className="text-xl font-bold text-white mb-4 text-center">每人操纵玩家数量</h3>
          <div className="flex items-center justify-center gap-4">
            <div className="flex items-center gap-2">
              <button
                className="w-10 h-10 bg-white/20 hover:bg-white/30 rounded-lg text-white font-bold text-xl transition-colors"
                onClick={() => setPlayerCount(Math.max(1, playerCount - 1))}
              >
                -
              </button>
              <input
                type="number"
                min="1"
                max="500"
                value={playerCount}
                onChange={(e) => {
                  const val = parseInt(e.target.value) || 1
                  setPlayerCount(Math.max(1, Math.min(500, val)))
                }}
                className="w-20 px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-center text-2xl font-bold text-squid-pink focus:outline-none focus:border-squid-pink"
              />
              <button
                className="w-10 h-10 bg-white/20 hover:bg-white/30 rounded-lg text-white font-bold text-xl transition-colors"
                onClick={() => setPlayerCount(Math.min(500, playerCount + 1))}
              >
                +
              </button>
              <span className="text-white/60 text-xl ml-1">人</span>
            </div>
          </div>
          <div className="flex justify-center gap-2 mt-3">
            {[1, 5, 10, 15, 20].map((c) => (
              <button
                key={c}
                className={`px-3 py-1 rounded-lg text-sm transition-colors ${
                  playerCount === c 
                    ? 'bg-squid-pink text-white' 
                    : 'bg-white/10 text-white/60 hover:bg-white/20'
                }`}
                onClick={() => setPlayerCount(c)}
              >
                {c}人
              </button>
            ))}
          </div>
          <p className="text-white/40 text-xs text-center mt-2">每个手机用户将操控多个虚拟玩家</p>
        </motion.div>

        {/* 生命数设置 */}
        <motion.div 
          className="mb-6"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.68 }}
        >
          <h3 className="text-xl font-bold text-white mb-4 text-center">每人生命数</h3>
          <div className="flex items-center justify-center gap-4">
            <div className="flex items-center gap-2">
              <button
                className="w-10 h-10 bg-white/20 hover:bg-white/30 rounded-lg text-white font-bold text-xl transition-colors"
                onClick={() => setLives(Math.max(1, lives - 1))}
              >
                -
              </button>
              <input
                type="number"
                min="1"
                max="99"
                value={lives}
                onChange={(e) => {
                  const val = parseInt(e.target.value) || 1
                  setLives(Math.max(1, Math.min(99, val)))
                }}
                className="w-16 px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-center text-2xl font-bold text-squid-pink focus:outline-none focus:border-squid-pink"
              />
              <button
                className="w-10 h-10 bg-white/20 hover:bg-white/30 rounded-lg text-white font-bold text-xl transition-colors"
                onClick={() => setLives(Math.min(99, lives + 1))}
              >
                +
              </button>
              <span className="text-white/60 text-xl ml-1">❤️</span>
            </div>
          </div>
          <div className="flex justify-center gap-2 mt-3">
            {[1, 3, 5, 10].map((l) => (
              <button
                key={l}
                className={`px-3 py-1 rounded-lg text-sm transition-colors ${
                  lives === l 
                    ? 'bg-squid-pink text-white' 
                    : 'bg-white/10 text-white/60 hover:bg-white/20'
                }`}
                onClick={() => setLives(l)}
              >
                {l}条命
              </button>
            ))}
          </div>
          <p className="text-white/40 text-xs text-center mt-2">被淘汰后若有剩余生命，将重置回起点继续</p>
        </motion.div>

        {/* 时长设置 */}
        <motion.div 
          className="mb-8"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.7 }}
        >
          <h3 className="text-xl font-bold text-white mb-4 text-center">游戏时长</h3>
          <div className="flex items-center justify-center gap-4">
            <div className="flex items-center gap-2">
              <button
                className="w-10 h-10 bg-white/20 hover:bg-white/30 rounded-lg text-white font-bold text-xl transition-colors"
                onClick={() => setDuration(Math.max(10, duration - 10))}
              >
                -
              </button>
              <input
                type="number"
                min="10"
                max="9999"
                value={duration}
                onChange={(e) => {
                  const val = parseInt(e.target.value) || 10
                  setDuration(Math.max(10, Math.min(9999, val)))
                }}
                className="w-24 px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-center text-2xl font-bold text-squid-pink focus:outline-none focus:border-squid-pink"
              />
              <button
                className="w-10 h-10 bg-white/20 hover:bg-white/30 rounded-lg text-white font-bold text-xl transition-colors"
                onClick={() => setDuration(Math.min(9999, duration + 10))}
              >
                +
              </button>
              <span className="text-white/60 text-xl ml-1">秒</span>
            </div>
          </div>
          <div className="flex justify-center gap-2 mt-4">
            {[60, 120, 180, 300, 600].map((t) => (
              <button
                key={t}
                className={`px-3 py-1 rounded-lg text-sm transition-colors ${
                  duration === t 
                    ? 'bg-squid-pink text-white' 
                    : 'bg-white/10 text-white/60 hover:bg-white/20'
                }`}
                onClick={() => setDuration(t)}
              >
                {t >= 60 ? `${t / 60}分钟` : `${t}秒`}
              </button>
            ))}
          </div>
          <p className="text-white/40 text-sm text-center mt-2">可输入10-9999秒任意时长</p>
        </motion.div>

        {/* 开始按钮 */}
        <motion.div 
          className="text-center"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.8 }}
        >
          <motion.button
            className="btn-squid text-xl px-12 py-4"
            onClick={handleStartGame}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            🎮 进入游戏大厅
          </motion.button>
        </motion.div>
      </motion.div>

      {/* 底部信息 */}
      <motion.p 
        className="text-white/40 text-sm mt-6 z-10"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1 }}
      >
        支持50+玩家同时参与 | 手机扫码即可加入
      </motion.p>
    </div>
  )
}

export default Home
